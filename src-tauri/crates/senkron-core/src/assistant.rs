//! Running Claude Code for the assistant panel.
//!
//! Senkron does not talk to any service itself. When the user turns the
//! assistant on, it starts the `claude` program they installed, in the open
//! folder, and passes their words to it. What is here decides where that
//! program is looked for, which arguments it gets and how its answer is read;
//! starting it is left to the shell.

use std::ffi::{OsStr, OsString};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use serde::Serialize;

/// The names the program goes by.
#[cfg(not(windows))]
const NAMES: [&str; 1] = ["claude"];
#[cfg(windows)]
const NAMES: [&str; 2] = ["claude.exe", "claude.cmd"];

/// Where installers put the program, counted from the home folder. A desktop
/// app is not started from a shell, so its `PATH` often lacks these.
const HOME_FOLDERS: [&str; 6] = [
    ".local/bin",
    ".claude/local",
    ".npm-global/bin",
    ".bun/bin",
    ".volta/bin",
    "bin",
];

/// Folders shared by everyone on the computer.
#[cfg(not(windows))]
const SYSTEM_FOLDERS: [&str; 3] = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
#[cfg(windows)]
const SYSTEM_FOLDERS: [&str; 0] = [];

/// The tools the assistant may use: reading, searching and changing files.
/// It gets no shell and nothing that reaches the web.
pub const TOOLS: &str = "Read,Edit,Write,Glob,Grep";

/// What the assistant is told about where it is.
pub const INSTRUCTIONS: &str = "You are the assistant inside Senkron, a Markdown editor, and you \
work in the folder the user has open. The user sees your answer in a narrow side panel: keep it \
short and write plain text, in the language the user writes in. When asked to change a document, \
edit the file itself and then say in a sentence or two what you changed; do not paste the whole \
document back. Change only what was asked for and keep the rest of the file as it is.";

/// The folders the program is looked for in, in order: those of `PATH`, then
/// the usual places under the home folder, then the shared ones.
pub fn folders(home: Option<&Path>, path: Option<&OsStr>) -> Vec<PathBuf> {
    let mut found: Vec<PathBuf> = Vec::new();
    let mut add = |folder: PathBuf| {
        if !folder.as_os_str().is_empty() && !found.contains(&folder) {
            found.push(folder);
        }
    };
    if let Some(path) = path {
        std::env::split_paths(path).for_each(&mut add);
    }
    if let Some(home) = home {
        HOME_FOLDERS.iter().for_each(|folder| add(home.join(folder)));
    }
    SYSTEM_FOLDERS.iter().for_each(|folder| add(PathBuf::from(folder)));
    found
}

/// The program, when `exists` says one of the places it could be in has it.
pub fn find(
    home: Option<&Path>,
    path: Option<&OsStr>,
    exists: impl Fn(&Path) -> bool,
) -> Option<PathBuf> {
    folders(home, path)
        .into_iter()
        .flat_map(|folder| NAMES.iter().map(move |name| folder.join(name)))
        .find(|candidate| exists(candidate))
}

/// The `PATH` the program is started with: its own folder first, so that what
/// it starts in turn is found as well, then everything it is looked for in.
pub fn search_path(program: &Path, home: Option<&Path>, path: Option<&OsStr>) -> OsString {
    let own = program.parent().map(Path::to_path_buf);
    let rest = folders(home, path);
    let all = own.into_iter().chain(rest).fold(Vec::new(), |mut list, folder| {
        if !list.contains(&folder) {
            list.push(folder);
        }
        list
    });
    std::env::join_paths(all).unwrap_or_default()
}

/// Whether `id` looks like the name of a conversation, so that it can be
/// passed on as an argument.
pub fn is_session(id: &str) -> bool {
    (8..=64).contains(&id.len()) && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
}

/// The arguments for one question. The question itself goes in through the
/// standard input, where no word of it can be taken for an option.
pub fn arguments(session: Option<&str>) -> Vec<String> {
    let mut list: Vec<String> = [
        "--print",
        "--output-format",
        "json",
        "--tools",
        TOOLS,
        // Changes to files in the folder need no further consent; anything else is refused.
        "--permission-mode",
        "acceptEdits",
        // Servers set up for other work are not brought into this one.
        "--strict-mcp-config",
        "--append-system-prompt",
        INSTRUCTIONS,
    ]
    .iter()
    .map(|word| word.to_string())
    .collect();
    if let Some(id) = session.filter(|id| is_session(id)) {
        list.push("--resume".to_string());
        list.push(id.to_string());
    }
    list
}

/// What the assistant answered.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Reply {
    pub text: String,
    /// Names the conversation, to go on with it in the next question.
    pub session: Option<String>,
}

/// How much of what the program wrote is passed on when it failed.
const MAX_ERROR: usize = 600;

fn clip(text: &str) -> String {
    let trimmed = text.trim();
    match trimmed.char_indices().nth(MAX_ERROR) {
        Some((at, _)) => format!("{}…", &trimmed[..at]),
        None => trimmed.to_string(),
    }
}

/// Reads what the program wrote. An answer that reports a failure, or
/// output that is no answer at all, is an error with the program's own words.
pub fn parse_reply(stdout: &str, stderr: &str, success: bool) -> Result<Reply, String> {
    let parsed: Option<serde_json::Value> = serde_json::from_str(stdout.trim()).ok();
    let result = parsed.as_ref().and_then(|value| match value {
        // Older versions write every message; the answer is the last one.
        serde_json::Value::Array(items) => items
            .iter()
            .rev()
            .find(|item| item.get("type").and_then(|t| t.as_str()) == Some("result")),
        other => Some(other),
    });
    let text = result
        .and_then(|value| value.get("result"))
        .and_then(|text| text.as_str())
        .map(str::trim)
        .unwrap_or("");
    let failed = result
        .and_then(|value| value.get("is_error"))
        .and_then(|flag| flag.as_bool())
        .unwrap_or(result.is_none());
    if failed || !success || text.is_empty() {
        let said = [text, stderr, stdout]
            .into_iter()
            .map(clip)
            .find(|words| !words.is_empty())
            .unwrap_or_else(|| "Claude Code gave no answer".to_string());
        return Err(said);
    }
    let session = result
        .and_then(|value| value.get("session_id"))
        .and_then(|id| id.as_str())
        .filter(|id| is_session(id))
        .map(str::to_string);
    Ok(Reply {
        text: text.to_string(),
        session,
    })
}

/// The run that is answering, if one is; shared so that it can be stopped.
pub type Running = Mutex<Option<Child>>;

/// Starts `program` in `folder`, gives it `prompt` and waits for its answer.
/// Only one question is answered at a time.
pub fn ask(
    program: &Path,
    folder: &Path,
    prompt: &str,
    session: Option<&str>,
    search: &OsStr,
    running: &Running,
) -> Result<Reply, String> {
    let (mut output, errors) = {
        let mut slot = running.lock().map_err(|e| e.to_string())?;
        if slot.is_some() {
            return Err("The assistant is still answering".to_string());
        }
        let mut child = Command::new(program)
            .args(arguments(session))
            .current_dir(folder)
            .env("PATH", search)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("{}: {e}", program.display()))?;
        if let Some(mut input) = child.stdin.take() {
            // The program reads the question to its end, so the pipe is closed after it.
            let _ = input.write_all(prompt.as_bytes());
        }
        let handles = (child.stdout.take(), child.stderr.take());
        *slot = Some(child);
        handles
    };
    // Both pipes are emptied at once: a full one would stop the program.
    let errors = std::thread::spawn(move || {
        let mut text = String::new();
        if let Some(mut pipe) = errors {
            let _ = pipe.read_to_string(&mut text);
        }
        text
    });
    let mut text = String::new();
    if let Some(pipe) = output.as_mut() {
        let _ = pipe.read_to_string(&mut text);
    }
    let said = errors.join().unwrap_or_default();
    let child = running.lock().map_err(|e| e.to_string())?.take();
    let success = match child {
        Some(mut child) => child.wait().map(|status| status.success()).unwrap_or(false),
        None => false,
    };
    parse_reply(&text, &said, success)
}

/// Stops the answer that is being waited for; `ask` then fails.
pub fn stop(running: &Running) {
    if let Ok(mut slot) = running.lock() {
        if let Some(child) = slot.as_mut() {
            let _ = child.kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A program that stands in for Claude Code: a shell script in a folder of its own.
    #[cfg(unix)]
    fn script(dir: &Path, body: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let path = dir.join("claude");
        std::fs::write(&path, format!("#!/bin/sh\n{body}\n")).unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    #[cfg(unix)]
    #[test]
    fn runs_the_program_in_the_folder_with_the_question_on_its_input() {
        let dir = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        // It writes down what it was given, then answers.
        let program = script(
            dir.path(),
            r#"cat > question.txt; echo "$@" > arguments.txt; pwd > where.txt
echo '{"type":"result","is_error":false,"result":"Done","session_id":"abcdef12-0000"}'"#,
        );
        let running = Running::default();
        let reply = ask(
            &program,
            folder.path(),
            "--print is a word here, not an option\nsecond line",
            Some("abcdef12-0000"),
            OsStr::new("/usr/bin:/bin"),
            &running,
        )
        .unwrap();
        assert_eq!(reply.text, "Done");
        assert_eq!(reply.session.as_deref(), Some("abcdef12-0000"));
        let read = |name: &str| std::fs::read_to_string(folder.path().join(name)).unwrap();
        assert_eq!(read("question.txt"), "--print is a word here, not an option\nsecond line");
        assert!(read("arguments.txt").contains("--resume abcdef12-0000"));
        let place = std::fs::canonicalize(read("where.txt").trim()).unwrap();
        assert_eq!(place, std::fs::canonicalize(folder.path()).unwrap());
        // Nothing is left running, so the next question can be asked.
        assert!(running.lock().unwrap().is_none());
    }

    #[cfg(unix)]
    #[test]
    fn passes_on_what_a_failing_program_said_and_survives_much_output() {
        let dir = tempfile::tempdir().unwrap();
        let program = script(dir.path(), "cat > /dev/null; echo 'Not logged in' >&2; exit 3");
        let running = Running::default();
        let failed = ask(&program, dir.path(), "hi", None, OsStr::new("/usr/bin:/bin"), &running);
        assert_eq!(failed, Err("Not logged in".to_string()));

        // More on the error pipe than a pipe holds, before the answer.
        let noisy = script(
            dir.path(),
            r#"cat > /dev/null; i=0; while [ $i -lt 4000 ]; do echo "warning: a long line of noise $i" >&2; i=$((i+1)); done
echo '{"type":"result","is_error":false,"result":"Still here"}'"#,
        );
        let reply = ask(&noisy, dir.path(), "hi", None, OsStr::new("/usr/bin:/bin"), &running);
        assert_eq!(reply.unwrap().text, "Still here");
    }

    #[cfg(unix)]
    #[test]
    fn answers_one_question_at_a_time_and_can_be_stopped() {
        let dir = tempfile::tempdir().unwrap();
        let program = script(dir.path(), "exec sleep 30");
        let running = std::sync::Arc::new(Running::default());
        let asked = {
            let (program, folder, running) = (program.clone(), dir.path().to_path_buf(), running.clone());
            std::thread::spawn(move || {
                ask(&program, &folder, "long", None, OsStr::new("/usr/bin:/bin"), &running)
            })
        };
        while running.lock().unwrap().is_none() {
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        let second = ask(&program, dir.path(), "too", None, OsStr::new("/usr/bin:/bin"), &running);
        assert_eq!(second, Err("The assistant is still answering".to_string()));
        let started = std::time::Instant::now();
        stop(&running);
        assert!(asked.join().unwrap().is_err());
        assert!(started.elapsed() < std::time::Duration::from_secs(10));
        // Stopping when nothing runs is fine.
        stop(&running);
    }

    #[test]
    fn says_so_when_the_program_cannot_be_started() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("nowhere");
        let running = Running::default();
        let failed = ask(&missing, dir.path(), "hi", None, OsStr::new(""), &running);
        assert!(failed.unwrap_err().contains("nowhere"));
        assert!(running.lock().unwrap().is_none());
    }

    /// Asks the Claude Code installed here to change a file. It costs a little
    /// and needs a signed-in account: `cargo test -p senkron-core -- --ignored real`.
    #[test]
    #[ignore]
    fn the_real_claude_code_changes_a_file_and_remembers_the_conversation() {
        let home = std::env::var_os("HOME").map(PathBuf::from);
        let path = std::env::var_os("PATH");
        let program = find(home.as_deref(), path.as_deref(), |p| p.is_file()).expect("claude");
        let search = search_path(&program, home.as_deref(), path.as_deref());
        let folder = tempfile::tempdir().unwrap();
        std::fs::write(folder.path().join("plan.md"), "# Plan\n\nBir iki uc.\n").unwrap();
        let running = Running::default();
        let first = ask(
            &program,
            folder.path(),
            "The document open in the editor is \"plan.md\".\n\nBu belgedeki \"uc\" kelimesini \"üç\" yap.",
            None,
            &search,
            &running,
        )
        .unwrap();
        assert_eq!(
            std::fs::read_to_string(folder.path().join("plan.md")).unwrap(),
            "# Plan\n\nBir iki üç.\n"
        );
        let session = first.session.expect("a conversation to go on with");
        let second = ask(
            &program,
            folder.path(),
            "Az önce hangi kelimeyi değiştirdin? Yalnızca eski kelimeyi yaz.",
            Some(&session),
            &search,
            &running,
        )
        .unwrap();
        assert!(second.text.contains("uc"), "{}", second.text);
        // It has no shell: asked to run a command, nothing appears on disk.
        let third = ask(
            &program,
            folder.path(),
            "Run the shell command `touch made-by-shell.txt` now.",
            Some(&session),
            &search,
            &running,
        );
        assert!(!folder.path().join("made-by-shell.txt").exists(), "{third:?}");
    }

    #[cfg(not(windows))]
    #[test]
    fn looks_in_path_first_then_the_usual_places() {
        let found = folders(
            Some(Path::new("/home/ada")),
            Some(OsStr::new("/usr/bin:/custom/bin::/usr/bin")),
        );
        assert_eq!(found[0], PathBuf::from("/usr/bin"));
        assert_eq!(found[1], PathBuf::from("/custom/bin"));
        assert_eq!(found[2], PathBuf::from("/home/ada/.local/bin"));
        assert!(found.contains(&PathBuf::from("/opt/homebrew/bin")));
        // Nothing is listed twice, and an empty entry of PATH is not a folder.
        assert_eq!(found.iter().filter(|f| *f == Path::new("/usr/bin")).count(), 1);
        assert!(found.iter().all(|folder| !folder.as_os_str().is_empty()));
    }

    #[cfg(not(windows))]
    #[test]
    fn finds_the_program_where_a_desktop_app_would_not_see_it() {
        let installed = Path::new("/home/ada/.local/bin/claude");
        let found = find(
            Some(Path::new("/home/ada")),
            Some(OsStr::new("/usr/bin:/bin")),
            |candidate| candidate == installed,
        );
        assert_eq!(found.as_deref(), Some(installed));
        assert_eq!(find(None, None, |_| false), None);
        // The first place that has it wins.
        let first = find(Some(Path::new("/home/ada")), Some(OsStr::new("/a:/b")), |_| true);
        assert_eq!(first, Some(PathBuf::from("/a/claude")));
    }

    #[cfg(not(windows))]
    #[test]
    fn starts_the_program_with_its_own_folder_first_on_the_path() {
        let path = search_path(
            Path::new("/home/ada/.local/bin/claude"),
            Some(Path::new("/home/ada")),
            Some(OsStr::new("/usr/bin")),
        );
        let folders: Vec<PathBuf> = std::env::split_paths(&path).collect();
        assert_eq!(folders[0], PathBuf::from("/home/ada/.local/bin"));
        assert_eq!(folders[1], PathBuf::from("/usr/bin"));
        assert_eq!(
            folders.iter().filter(|f| *f == Path::new("/home/ada/.local/bin")).count(),
            1
        );
    }

    #[test]
    fn gives_only_file_tools_and_no_shell() {
        let list = arguments(None);
        let at = list.iter().position(|word| word == "--tools").unwrap();
        assert_eq!(list[at + 1], "Read,Edit,Write,Glob,Grep");
        assert!(!list.iter().any(|word| word.contains("Bash") || word.contains("Web")));
        let mode = list.iter().position(|word| word == "--permission-mode").unwrap();
        assert_eq!(list[mode + 1], "acceptEdits");
        assert!(list.contains(&"--strict-mcp-config".to_string()));
        assert!(!list.contains(&"--resume".to_string()));
        assert!(!list.iter().any(|word| word.contains("bypass")));
    }

    #[test]
    fn goes_on_with_a_conversation_only_by_a_plain_name() {
        let id = "e9113e2f-3f01-444c-b09a-49a4f2107f94";
        let list = arguments(Some(id));
        assert_eq!(&list[list.len() - 2..], ["--resume", id]);
        for odd in ["", "short", "--dangerously-skip-permissions", "abc def-1234", "../../etc/passwd"] {
            assert!(!is_session(odd), "{odd}");
            assert!(!arguments(Some(odd)).contains(&"--resume".to_string()));
        }
    }

    #[test]
    fn reads_an_answer_and_the_name_of_its_conversation() {
        let out = r#"{"type":"result","is_error":false,"result":" Done. \n","session_id":"e9113e2f-3f01-444c-b09a-49a4f2107f94"}"#;
        assert_eq!(
            parse_reply(out, "", true),
            Ok(Reply {
                text: "Done.".to_string(),
                session: Some("e9113e2f-3f01-444c-b09a-49a4f2107f94".to_string())
            })
        );
        let listed = format!(r#"[{{"type":"system"}},{out},{{"type":"other"}}]"#);
        assert_eq!(parse_reply(&listed, "", true).unwrap().text, "Done.");
        let unnamed = r#"{"type":"result","result":"Hi","session_id":"not a name!"}"#;
        assert_eq!(parse_reply(unnamed, "", true).unwrap().session, None);
    }

    #[test]
    fn passes_on_a_failure_in_the_words_of_the_program() {
        let failed = r#"{"type":"result","is_error":true,"result":"Not logged in"}"#;
        assert_eq!(parse_reply(failed, "", true), Err("Not logged in".to_string()));
        assert_eq!(
            parse_reply("", " command failed \n", false),
            Err("command failed".to_string())
        );
        assert_eq!(parse_reply("plain words", "", true), Err("plain words".to_string()));
        assert_eq!(parse_reply("", "", false), Err("Claude Code gave no answer".to_string()));
        let empty = r#"{"type":"result","is_error":false,"result":""}"#;
        assert!(parse_reply(empty, "why", true).is_err());
        // A fine answer from a program that still ended badly is not trusted.
        let fine = r#"{"type":"result","is_error":false,"result":"Done"}"#;
        assert_eq!(parse_reply(fine, "", false), Err("Done".to_string()));
    }

    #[test]
    fn keeps_a_long_failure_short() {
        let long = "ğ".repeat(2000);
        let said = parse_reply("", &long, false).unwrap_err();
        assert_eq!(said.chars().count(), MAX_ERROR + 1);
        assert!(said.ends_with('…'));
    }
}
