<p align="center"><img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Senkron"></p>

# Senkron

**English** · [Türkçe](#türkçe)

A free, open-source, local-first Markdown editor for the desktop. No accounts, no telemetry, no paid tier.

**Status:** early, but usable for writing. Preview builds for Apple Silicon Macs are on the [releases page](https://github.com/melihsozdinler/senkron/releases); on other systems build it from source (see [Develop](#develop)). Import is planned (see the [roadmap](#roadmap)).

## Features

### Writing

- **Live preview.** Headings, emphasis, links, images, lists, task checkboxes, quotes, tables, KaTeX math and Mermaid diagrams render in place while you type. The Markdown source of a line appears when the cursor reaches it, and a full source mode is one shortcut away (`Cmd/Ctrl+E`). Every code block has a **Copy** button that puts its code on the clipboard, without the fences.
- **Files are never rewritten.** Only what you edit changes; line endings and the byte-order mark are kept, and saving replaces the file in one step so a crash cannot leave half a file.
- **Editing helpers.** Paste an address over selected text to make a link, press `Tab` to nest list items, brackets close themselves, and bold, italic and link have shortcuts (`Cmd/Ctrl+B`, `I`, `K`).
- **Images.** Paste or drop an image and it is stored in an `assets` folder next to the document.
- **Image tools.** Hover over an image in the document and press "Edit image" to crop it (drag the frame or type numbers), resize it, convert it between PNG, JPEG and WebP, and lower the quality to make the file smaller; the new size is shown before you save. The result is saved as a copy next to the original and the document is pointed at it, so the original file is never changed and one undo brings it back. Location and camera details are not carried over into the copy.
- **Tables.** Inside a table, `Tab` and `Shift+Tab` move from cell to cell and line the columns up, and `Enter` goes down a row, adding one under the last. A row of buttons above the table adds and removes rows and columns and aligns the column the cursor is in. `Cmd/Ctrl+Alt+T` starts a new table.
- **Spelling.** The system's spelling checker underlines words it does not know, in the languages the system is set up for. It can be turned off in the view menu.
- **Find and replace**, with matches inside hidden markup revealed.
- **Focus mode and typewriter mode** for long writing sessions.
- **Word and character count** in the status bar.

### Finding your way

- **A first tour.** The first launch opens a six-step tour of where things are; it can be skipped, and opened again from the menu ("Take the tour"). It is written in English and Turkish; in the other languages its text is still English.
- **Start page** with suggested and recent documents. Suggestions are ranked on this computer from your own history: how often and how lately a document was opened, what you usually open after the current one, and whether it is in the open workspace. Nothing is sent anywhere. A document or a workspace can be taken off the list with the × beside it, and "Clear recent documents" (on the start page and in the menu) forgets them all, along with where the cursor was in them. The files are not touched.
- **Workspaces.** Every folder you open is remembered with the document it was last showing. Switch between them from the sidebar, or create a new workspace folder and start writing in it.
- **File browser** in the sidebar, drawn as a tree with a filter box: folders open and close with a click, and files sit under their folder. Create documents and folders, rename them, move them to another folder (drag a row onto a folder, or use "Move to…"), or move them to the trash: from the button on each row, a right click, or `F2` to rename. A name that is taken is never replaced, the open document follows a rename, and what you remove goes to the system trash, where it can be restored.
- **Pictures, video and other files.** The file list shows documents until you ask for more with the switch above it: **Media** lists the pictures, video and sound of the folder, **All files** lists everything in it. A file that is not a document opens in a viewer in place of the editor: pictures are drawn to fit the window (a click shows them at their actual size), video and sound play with the system's controls, and text files such as CSV, JSON or code are shown to read. The left and right arrow keys step through the files of the list, `Esc` closes the viewer, and the document you were writing is behind it exactly as you left it, unsaved text included. Files with no preview can be shown in their folder. A link in a document to a picture or a recording opens it in the viewer too. These files can be renamed (keeping their extension), moved and trashed like documents.
- **Links follow the files.** When a document, picture or folder is renamed or moved, the links and images that lead to it are rewritten in every document of the folder, and a moved document's own links are counted from its new place.
- **Links between documents.** Type `[[` and pick a document: `[[Plan]]`, `[[Plan#Heading]]` or `[[Plan|shown text]]`. `Cmd/Ctrl`+click follows a link, to another document or to a heading, and starts the document when there is none by that name. Under the outline, **Linked from** lists the documents that link to the open one.
- **Tags.** A `#tag` in the text is marked, offered again while you type, and listed above the files with the number of its documents; pressing one narrows the file list to them. A tag covers the ones under it, so `#work` also finds `#work/alpha`.
- **Quick open** (`Cmd/Ctrl+P`): jump to any file in the folder by typing a few letters.
- **Search across the folder** (`Cmd/Ctrl+Shift+F`), case-insensitive, including Turkish letters (`İ`/`ı`).
- **Outline** of the document's headings that follows the cursor.
- **Notes and comments** (`Cmd/Ctrl+Shift+N`). Select text and comment on it, or write a note about the whole document. Commented text is marked in the editor and the mark stays on it while you write around it; a comment's card in the sidebar leads back to its text. Notes are not written into the Markdown: they are kept on your computer in a file beside the document that carries its name (`plan.md` → `plan.md.notes.json`), and that file is renamed and moved to the trash together with the document. A note can be marked as **resolved**: it leaves the list and the count, its text stays only faintly underlined, and "Show resolved" brings it back to be reopened. With a folder open, **All documents** lists the notes of every document in it; pressing one opens its document at the commented text.
- **Session restore**: the last folder, file and cursor position come back on launch.

### Comparing and syncing

- **Compare** (`Cmd/Ctrl+D`): what you typed since the last save, or the document against any other file. Side by side or in one column, as Markdown source with the changed words marked, or as the rendered documents block by block.
- **iCloud Drive, Google Drive, Dropbox and OneDrive folders** are found on the computer and offered on the start page. Senkron opens the folder the storage app keeps in sync; it never signs in to an account or talks to a cloud service.
- **Changes from other devices.** When a sync replaces the open file, it is reloaded as the window comes back. If you have unsaved text, nothing is replaced, and saving asks first.
- **Auto-save** (off by default). It never overwrites a file that changed on disk.
- **Version history.** A version of a document is kept when it is opened and when it is saved, up to 60 of them, with saves less than five minutes apart counted as one. "Version history…" in the menu lists them; pick one to compare it with the current text and, if you want, restore it. Versions are kept in the app's own data folder on this computer, not beside the document, and follow a document that is renamed or moved in the app. "Delete all versions" in that list throws away the versions kept of the document, after asking.

### Assistant (optional)

- **Claude Code in the sidebar.** If [Claude Code](https://claude.com/claude-code) is installed on your computer, the Assistant tab lets you ask about the open folder or have a document changed: "shorten the introduction", "translate this document into English", "which notes mention the budget?". Senkron starts Claude Code in the open folder and shows its answer; a change it makes appears in the editor.
- **Off until you turn it on.** Nothing is looked for or started before that, and the tab says what turning it on means.
- **Files only, in the open folder.** The assistant is given tools to read, search and change files, and no shell and no access to the web. Reading or writing outside the open folder is refused.
- **Shows what it is connected to.** A card at the top of the tab names the connection (Claude Code and where it is installed), the folder it works in and what it may use. While an answer is on its way the tab says so and counts the seconds.
- **You can go back.** The open document is saved before a question is passed on, and that text is kept in its version history.

### Export and copy

- **Export** to a single self-contained HTML file, to a Word document (.docx), to PDF through the print dialog, or to plain text. When the document has notes, the export menu offers **Include notes and comments**: in a Word file a comment becomes a real Word comment on its text; in HTML, PDF and rich text the commented text is marked and numbered, and the notes are listed at the end.
- **Word documents** keep the structure: headings use Word's own heading styles, lists are real lists, tables are tables, links work, and pictures stored beside the document are put inside the file.
- **Copy** the Markdown source, or the formatted text as rich text for pasting into mail and word processors.

### View

- **Sidebar width.** Drag the edge of the sidebar to make it wider or narrower (or focus the edge and use the arrow keys); a double click returns it to the usual width. The width is remembered.
- **Tooltips.** Resting the pointer on a button, or reaching it with the keyboard, says what it does and shows its shortcut.
- **Zoom** the document from 50% to 300% (`Cmd/Ctrl +`, `-`, `0`, or pick a scale in the status bar). Each document remembers its own scale.
- **Interface size**: the toolbar, sidebar and menus have their own scale in the view menu, separate from the document zoom.
- **Menu** with every command in one place: new document, open, new workspace, recent documents, save, copy, zoom, compare. On macOS the same commands are also in the menu bar at the top of the screen, under File, Edit, View and Help, in the language of the app.
- **40 interface languages**, including right-to-left ones (Arabic, Hebrew, Persian, Urdu). The app follows the system language until you pick one. The translations were machine-written and have not been reviewed by native speakers; corrections are welcome.

### Privacy and safety

- **Access only to what you open.** The app reads and writes inside folders you picked in a system dialog (or the folder of a file you picked) and your detected cloud folders, and nowhere else. The list is kept outside the window, so nothing running inside it can widen it.
- **Web images load only when you ask.** A button stands in for an image on another server until you press it, so opening a document tells nobody that you are reading it.
- **Links never navigate the app away**, and unsafe link types are dropped on export.
- **No network use of its own**: no accounts, no telemetry, no update pings. The one thing that reaches the network is the assistant, and only after you turn it on: Claude Code, which you installed and signed in to, sends what you write to it and the files it reads to Anthropic, on your account and at your cost. Senkron itself still sends nothing.

### Shortcuts

`Cmd` on macOS, `Ctrl` on Windows and Linux.

| Shortcut                                 | Action                                                      |
| ---------------------------------------- | ----------------------------------------------------------- |
| `Cmd/Ctrl+N`                             | New document                                                |
| `Cmd/Ctrl+O`                             | Open a file                                                 |
| `Cmd/Ctrl+Shift+O`                       | Open a folder                                               |
| `Cmd/Ctrl+S` / `Cmd/Ctrl+Shift+S`        | Save / Save as                                              |
| `Cmd/Ctrl+P`                             | Quick open                                                  |
| `Cmd/Ctrl+Shift+F`                       | Search across the folder                                    |
| `Cmd/Ctrl+Shift+N`                       | Notes and comments                                          |
| `Cmd/Ctrl+E`                             | Switch between live preview and source                      |
| `Cmd/Ctrl+D`                             | Compare                                                     |
| `Cmd/Ctrl+B` / `I` / `K`                 | Bold / italic / link                                        |
| `Cmd/Ctrl+Alt+T`                         | Start a table                                               |
| `Tab` / `Shift+Tab` / `Enter` in a table | Next cell / previous cell / next row                        |
| `Cmd/Ctrl`+click                         | Follow a link, a `[[document link]]` or a `#tag`            |
| `Cmd/Ctrl +` / `-` / `0`                 | Zoom in / out / reset                                       |
| `Cmd/Ctrl+\`                             | Show or hide the sidebar                                    |
| `F2`                                     | Rename the file or folder that has the focus in the sidebar |
| `←` / `→` / `Esc` in the viewer          | Previous file / next file / close the viewer                |

### Known limits

- Links are rewritten only for renames and moves made in the app, and only in the documents of the open folder. The open document is loaded again when its links are rewritten, which empties its undo history. Links by reference to a definition elsewhere and absolute paths are left as they are.
- In an export a `[[document link]]` is written as its words, not as a link, and `#tags` stay as they are. The list of tags and of linking documents is read when a folder is opened and after each save here; changes another program makes meanwhile show up the next time the folder is opened. Folders with more than 3000 documents are not read through.
- Table editing works on tables that start their lines, not on ones inside a quote or a list, and it rewrites the whole table with its columns lined up. Columns line up by character count, so text in scripts with wide characters may look uneven.
- Spelling is checked by the system's web view: the languages and the suggestions are the system's, and they could not be tested here on Windows or Linux.
- Version history is local to this computer and is not synced. Versions of a document that was renamed or moved outside the app stay under its old name, and versions of a removed document are not deleted. Documents larger than 4 MB are not copied.
- The assistant needs Claude Code installed and signed in; Senkron does not install it. The answer appears when it is complete, not word by word, and is shown as plain text. Only the open document gets a version to go back to: other files the assistant changes or creates do not, and a file it removes is gone. Hooks, instructions and permission rules from your own Claude Code settings apply to these runs as well, and rules there that allow more are not undone by Senkron. Stopping an answer ends the run, but what it had already written stays. Conversations are not kept after the folder or the app is closed. Tried on macOS only; Codex and Grok are not supported yet.
- In its usual mode the file browser lists Markdown files, and folders that hold some or hold nothing at all; a new folder disappears from that list once it holds only other kinds of files, and is found again under "All files". Hidden files and the `node_modules` and `target` folders are left out of every mode.
- The viewer shows what the system's web view can draw or play: PNG, JPEG, GIF, WebP, AVIF, SVG, BMP, ICO, HEIC and TIFF pictures, MP4, MOV, M4V, WebM and OGV video, and MP3, M4A, AAC, WAV, OGG, Opus and FLAC sound; which of these actually work depends on the system, and a file it cannot handle says so. PDF, Word and other files have no preview. Text files are shown to read, not to edit, their first 200,000 characters, and not at all above 64 MB. Quick open, search, tags and links still work on documents only. Links to other files in documents are followed for pictures, video and sound only. Playing video and showing files in their folder run in the desktop shell, which the automated tests do not exercise.
- The image tools work on PNG, JPEG, WebP, BMP and AVIF files stored on the computer; not on SVG, GIF, web images or images written into the document as data. WebP can only be written where the system's web view can encode it, which the macOS one currently cannot, so there the choice is PNG or JPEG. The original image stays in the folder after editing; nothing removes it for you.
- In a Word export, formulas are kept as their TeX source and Mermaid diagrams as their code; neither is drawn. Footnotes are listed at the end instead of at the foot of the page. Pictures on the web, and SVG, WebP and AVIF pictures, are not embedded: their description is written in their place. Code is not coloured.
- Notes go into an export only when that is turned on, and never into plain text. A comment on a code block, a formula or a diagram cannot be marked there and is listed with the notes at the end; a comment on text written with escapes marks the whole stretch of text around it. Word comments carry "Senkron" as their author. How Word shows them could not be checked here: there is no Word on this computer. A comment finds its text again by its words, so when the commented words themselves are rewritten in another program the comment is kept but no longer marked. If the notes file is changed by another program while the document is open, the next change to a note here replaces it. A notes file this version cannot read is left alone and notes are switched off for that document. Resolved notes are left out of exports. The list of all documents reads the notes files when it is shown and when the folder's files change; notes another program writes meanwhile appear after that, and a notes file that cannot be read is skipped without a message.
- Documents larger than about 1 MB are previewed only in part; source mode shows all of them.
- The rendered comparison works block by block, not word by word.
- Opening a single file gives the app access to that file's whole folder.
- Links (symlinks) that point outside an opened folder are refused.

## Türkçe

[English](#senkron) · **Türkçe**

Masaüstü için ücretsiz, açık kaynaklı, dosyalarınızı kendi bilgisayarınızda tutan bir Markdown editörü. Hesap yok, veri toplama yok, ücretli sürüm yok.

**Durum:** erken aşamada, ama yazı yazmak için kullanılabilir. Apple Silicon Mac'ler için ön sürümler [sürümler sayfasında](https://github.com/melihsozdinler/senkron/releases); diğer sistemlerde kaynaktan derlemeniz gerekir ([Develop](#develop) bölümüne bakın). İçe aktarma planlanıyor ([yol haritası](#roadmap)).

### Yazma

- **Canlı önizleme.** Başlıklar, vurgular, bağlantılar, görseller, listeler, görev kutuları, alıntılar, tablolar, KaTeX formülleri ve Mermaid diyagramları siz yazarken yerinde görüntülenir. İmleç bir satıra geldiğinde o satırın Markdown kaynağı görünür; tam kaynak görünümü tek kısayol uzaklıkta (`Cmd/Ctrl+E`). Her kod bloğunda, kodu çitleri olmadan panoya alan bir **Kopyala** düğmesi bulunur.
- **Dosyalar baştan yazılmaz.** Yalnızca düzenlediğiniz yer değişir; satır sonları ve bayt sıra işareti (BOM) korunur. Kaydetme dosyayı tek adımda değiştirir, bu yüzden bir çökme yarım dosya bırakamaz.
- **Düzenleme yardımcıları.** Seçili metnin üzerine bir adres yapıştırınca bağlantı olur, `Tab` liste maddesini içeri alır, parantezler kendiliğinden kapanır; kalın, italik ve bağlantı için kısayollar vardır (`Cmd/Ctrl+B`, `I`, `K`).
- **Görseller.** Yapıştırdığınız ya da sürükleyip bıraktığınız görsel, belgenin yanındaki `assets` klasörüne kaydedilir.
- **Görsel araçları.** Belgedeki bir görselin üzerine gelip "Görseli düzenle"ye basın: kırpın (çerçeveyi sürükleyerek ya da sayı yazarak), yeniden boyutlandırın, PNG, JPEG ve WebP arasında dönüştürün, dosyayı küçültmek için kaliteyi düşürün; yeni boyut kaydetmeden önce gösterilir. Sonuç, özgün dosyanın yanına kopya olarak kaydedilir ve belge ona yönlendirilir; özgün dosya hiç değişmez ve tek bir geri al onu geri getirir. Konum ve kamera bilgileri kopyaya taşınmaz.
- **Tablolar.** Tablonun içinde `Tab` ve `Shift+Tab` hücreden hücreye geçer ve sütunları hizalar; `Enter` bir alt satıra iner, son satırın altında yenisini açar. Tablonun üstündeki düğmeler satır ve sütun ekler, siler ve imlecin bulunduğu sütunu hizalar. `Cmd/Ctrl+Alt+T` yeni bir tablo başlatır.
- **Yazım denetimi.** Sistemin yazım denetleyicisi, tanımadığı sözcüklerin altını sistemde kurulu dillerde çizer. Görünüm menüsünden kapatılabilir.
- **Bul ve değiştir.** Gizlenmiş işaretlemenin içindeki eşleşmeler de gösterilir.
- **Odak modu ve daktilo modu**, uzun yazı oturumları için.
- **Sözcük ve karakter sayısı** durum çubuğunda.

### Belgeler arasında gezinme

- **İlk tur.** Uygulama ilk açıldığında neyin nerede olduğunu gösteren altı adımlı bir tur açılır; geçilebilir ve menüden ("Tura çık") yeniden açılabilir. Tur İngilizce ve Türkçe yazıldı; öteki dillerde metni şimdilik İngilizce.
- **Başlangıç sayfası**, önerilen ve son açılan belgelerle. Öneriler bu bilgisayarda, kendi geçmişinizden sıralanır: belgenin ne sıklıkla ve ne kadar yakın zamanda açıldığı, şu anki belgeden sonra genellikle hangisini açtığınız ve açık çalışma alanında olup olmadığı. Hiçbir şey dışarı gönderilmez. Bir belge ya da çalışma alanı yanındaki × ile listeden çıkarılabilir; "Son belgeleri temizle" (başlangıç sayfasında ve menüde) hepsini, imlecin belgelerde nerede kaldığıyla birlikte unutur. Dosyalara dokunulmaz.
- **Çalışma alanları.** Açtığınız her klasör, en son gösterdiği belgeyle birlikte hatırlanır. Kenar çubuğundan aralarında geçiş yapabilir ya da yeni bir çalışma alanı klasörü oluşturup yazmaya başlayabilirsiniz.
- **Dosya gezgini** kenar çubuğunda, süzme kutusuyla ve ağaç görünümünde: klasörler tıklayınca açılıp kapanır, dosyalar klasörlerinin altında durur. Belge ve klasör oluşturun, yeniden adlandırın, başka bir klasöre taşıyın (satırı bir klasörün üzerine sürükleyin ya da "Taşı…" seçeneğini kullanın) ya da çöp kutusuna taşıyın: her satırdaki düğmeden, sağ tıklamayla ya da yeniden adlandırmak için `F2` ile. Kullanılan bir adın üzerine asla yazılmaz, açık belge yeni adını izler ve kaldırdığınız şey sistemin çöp kutusuna gider; oradan geri alınabilir.
- **Resimler, videolar ve diğer dosyalar.** Dosya listesi, üstündeki anahtarla daha fazlasını isteyene kadar belgeleri gösterir: **Medya** klasördeki resim, video ve ses dosyalarını, **Tüm dosyalar** klasördeki her şeyi listeler. Belge olmayan bir dosya editörün yerinde bir görüntüleyicide açılır: resimler pencereye sığacak biçimde çizilir (tıklayınca gerçek boyutunda görünür), video ve ses sistemin denetimleriyle oynatılır, CSV, JSON ya da kod gibi metin dosyaları okunmak üzere gösterilir. Sol ve sağ ok tuşları listedeki dosyalar arasında gezdirir, `Esc` görüntüleyiciyi kapatır; yazmakta olduğunuz belge, kaydedilmemiş metniyle birlikte, bıraktığınız gibi arkada durur. Önizlemesi olmayan dosyalar klasörlerinde gösterilebilir. Belgedeki bir resme ya da kayda giden bağlantı da onu görüntüleyicide açar. Bu dosyalar belgeler gibi yeniden adlandırılabilir (uzantıları korunur), taşınabilir ve çöp kutusuna gönderilebilir.
- **Bağlantılar dosyaları izler.** Bir belge, görsel ya da klasör yeniden adlandırıldığında veya taşındığında, ona giden bağlantılar ve görseller klasördeki bütün belgelerde yeniden yazılır; taşınan belgenin kendi bağlantıları da yeni yerine göre düzeltilir.
- **Belgeler arası bağlantı.** `[[` yazıp bir belge seçin: `[[Plan]]`, `[[Plan#Başlık]]` ya da `[[Plan|görünen metin]]`. `Cmd/Ctrl`+tıklama bağlantıyı izler: başka bir belgeye ya da bir başlığa gider, o adda belge yoksa belgeyi başlatır. Taslağın altındaki **Bağlananlar** listesi, açık belgeye bağlantı veren belgeleri gösterir.
- **Etiketler.** Metindeki `#etiket` işaretlenir, yazarken yeniden önerilir ve dosyaların üstünde belge sayısıyla listelenir; birine basmak dosya listesini o belgelere daraltır. Bir etiket altındakileri de kapsar: `#iş`, `#iş/alfa` etiketini de bulur.
- **Hızlı aç** (`Cmd/Ctrl+P`): birkaç harf yazarak klasördeki herhangi bir dosyaya atlayın.
- **Klasörde arama** (`Cmd/Ctrl+Shift+F`): büyük/küçük harf ayırmaz, Türkçe harfleri (`İ`/`ı`) doğru eşler.
- **Belge taslağı**: başlıkların listesi imleci izler.
- **Notlar ve yorumlar** (`Cmd/Ctrl+Shift+N`). Metin seçip yorum ekleyin ya da belgenin tümü için bir not yazın. Yorum yapılan metin editörde işaretlenir ve çevresinde yazdıkça işaret metnin üzerinde kalır; kenar çubuğundaki yorum kartı sizi metnine götürür. Notlar Markdown'ın içine yazılmaz: bilgisayarınızda, belgenin yanında ve onun adını taşıyan bir dosyada saklanır (`plan.md` → `plan.md.notes.json`); bu dosya belgeyle birlikte yeniden adlandırılır ve çöp kutusuna taşınır. Bir not **çözüldü** olarak işaretlenebilir: listeden ve sayaçtan çıkar, metni yalnızca silik bir alt çizgiyle kalır; "Çözülenleri göster" onu geri getirir ve yeniden açılabilir. Klasör açıkken **Tüm belgeler**, klasördeki her belgenin notlarını listeler; birine basmak belgesini yorum yapılan metinde açar.
- **Oturumu geri yükleme**: son klasör, dosya ve imleç konumu açılışta geri gelir.

### Karşılaştırma ve eşitleme

- **Karşılaştır** (`Cmd/Ctrl+D`): son kayıttan beri yazdıklarınız ya da belgenin başka bir dosyayla farkı. Yan yana iki sütunda ya da tek sütunda; değişen sözcükleri işaretlenmiş Markdown kaynağı olarak ya da görüntülenmiş belgeler olarak blok blok.
- **iCloud Drive, Google Drive, Dropbox ve OneDrive klasörleri** bilgisayarda bulunur ve başlangıç sayfasında sunulur. Senkron, depolama uygulamasının eşitlediği klasörü açar; hiçbir hesaba giriş yapmaz, hiçbir bulut servisiyle konuşmaz.
- **Başka cihazlardan gelen değişiklikler.** Eşitleme açık dosyayı değiştirdiğinde, pencereye döndüğünüzde dosya yeniden yüklenir. Kaydedilmemiş metniniz varsa hiçbir şey değiştirilmez ve kaydetmeden önce size sorulur.
- **Otomatik kaydetme** (varsayılan olarak kapalı). Diskte değişmiş bir dosyanın üzerine asla yazmaz.
- **Sürüm geçmişi.** Belge açıldığında ve kaydedildiğinde bir sürümü saklanır; en çok 60 sürüm tutulur ve beş dakikadan kısa aralıklı kayıtlar tek sürüm sayılır. Menüdeki "Sürüm geçmişi…" bunları listeler; birini seçip şimdiki metinle karşılaştırabilir, isterseniz geri yükleyebilirsiniz. Sürümler belgenin yanında değil, bu bilgisayarda uygulamanın kendi veri klasöründe tutulur ve uygulama içinde yeniden adlandırılan ya da taşınan belgeyi izler. Aynı listedeki "Tüm sürümleri sil", onay aldıktan sonra belgenin saklanan sürümlerini siler.

### Asistan (isteğe bağlı)

- **Kenar çubuğunda Claude Code.** Bilgisayarınızda [Claude Code](https://claude.com/claude-code) kuruluysa, Asistan sekmesinden açık klasör hakkında soru sorabilir ya da bir belgeyi değiştirtebilirsiniz: "girişi kısalt", "bu belgeyi İngilizceye çevir", "hangi notlarda bütçe geçiyor?". Senkron, Claude Code'u açık klasörde başlatır ve yanıtını gösterir; yaptığı değişiklik editörde görünür.
- **Siz açana kadar kapalı.** Açılmadan önce hiçbir şey aranmaz ya da başlatılmaz; sekme, açmanın ne anlama geldiğini söyler.
- **Yalnızca dosyalar, yalnızca açık klasör.** Asistana dosya okuma, arama ve değiştirme araçları verilir; kabuk ve web erişimi verilmez. Açık klasörün dışında okuma ve yazma reddedilir.
- **Neye bağlı olduğunu gösterir.** Sekmenin üstündeki kart bağlantıyı (Claude Code ve kurulu olduğu yer), çalıştığı klasörü ve neleri kullanabildiğini gösterir. Yanıt beklenirken sekme bunu belirtir ve geçen saniyeleri sayar.
- **Geri dönebilirsiniz.** Soru iletilmeden önce açık belge kaydedilir ve o metin sürüm geçmişinde saklanır.

### Dışa aktarma ve kopyalama

- **Dışa aktarma**: kendi kendine yeten tek bir HTML dosyasına, Word belgesine (.docx), yazdırma penceresi üzerinden PDF'e ya da düz metne. Belgenin notları varsa dışa aktarma menüsünde **Notları ve yorumları dahil et** seçeneği çıkar: Word dosyasında yorum, metninin üzerinde gerçek bir Word yorumu olur; HTML, PDF ve zengin metinde yorum yapılan metin işaretlenip numaralanır ve notlar sonda listelenir.
- **Word belgeleri** yapıyı korur: başlıklar Word'ün kendi başlık stillerini kullanır, listeler gerçek listedir, tablolar tablodur, bağlantılar çalışır ve belgenin yanında duran görseller dosyanın içine konur.
- **Kopyalama**: Markdown kaynağını ya da biçimlendirilmiş metni (e-postaya ve kelime işlemcilere yapıştırmak için zengin metin olarak).

### Görünüm

- **Kenar çubuğu genişliği.** Kenar çubuğunun kenarını sürükleyerek genişletin ya da daraltın (ya da kenara odaklanıp ok tuşlarını kullanın); çift tıklama olağan genişliğe döndürür. Genişlik hatırlanır.
- **İpuçları.** İmleci bir düğmenin üzerinde bekletmek ya da düğmeye klavyeyle gelmek, ne yaptığını ve kısayolunu gösterir.
- **Yakınlaştırma**: belgeyi %50 ile %300 arasında ölçekleyin (`Cmd/Ctrl +`, `-`, `0` ya da durum çubuğundan bir ölçek seçin). Her belge kendi ölçeğini hatırlar.
- **Arayüz boyutu**: araç çubuğu, kenar çubuğu ve menülerin, belge yakınlaştırmasından bağımsız kendi ölçeği vardır (görünüm menüsünde).
- **Menü**: bütün komutlar tek yerde; yeni belge, aç, yeni çalışma alanı, son belgeler, kaydet, kopyala, yakınlaştır, karşılaştır. macOS'te aynı komutlar ekranın üstündeki menü çubuğunda da yer alır: Dosya, Düzen, Görünüm ve Yardım başlıkları altında, uygulamanın dilinde.
- **40 arayüz dili**, sağdan sola yazılanlar dahil (Arapça, İbranice, Farsça, Urduca). Siz bir dil seçene kadar uygulama sistem dilini izler. Çeviriler makineyle yazıldı ve ana dili konuşanlarca gözden geçirilmedi; düzeltmeler memnuniyetle karşılanır.

### Gizlilik ve güvenlik

- **Yalnızca açtıklarınıza erişim.** Uygulama, sistem penceresinden seçtiğiniz klasörlerin (ya da seçtiğiniz dosyanın klasörünün) ve bulunan bulut klasörlerinizin içinde okur ve yazar; başka hiçbir yerde değil. Bu liste pencerenin dışında tutulur, yani pencerenin içinde çalışan hiçbir şey onu genişletemez.
- **Web görselleri yalnızca siz isteyince yüklenir.** Başka bir sunucudaki görselin yerinde, siz basana kadar bir düğme durur; böylece bir belgeyi açmanız, onu okuduğunuzu kimseye bildirmez.
- **Bağlantılar uygulamayı başka bir sayfaya götürmez**; güvenli olmayan bağlantı türleri dışa aktarmada çıkarılır.
- **Kendi başına ağ kullanmaz**: hesap yok, veri toplama yok, güncelleme denetimi yok. Ağa ulaşan tek şey asistandır, o da yalnızca siz açtıktan sonra: sizin kurup oturum açtığınız Claude Code, ona yazdıklarınızı ve okuduğu dosyaları sizin hesabınızla ve sizin ücretinize Anthropic'e gönderir. Senkron'un kendisi yine hiçbir şey göndermez.

### Kısayollar

macOS'te `Cmd`, Windows ve Linux'ta `Ctrl`.

| Kısayol                               | İşlem                                                           |
| ------------------------------------- | --------------------------------------------------------------- |
| `Cmd/Ctrl+N`                          | Yeni belge                                                      |
| `Cmd/Ctrl+O`                          | Dosya aç                                                        |
| `Cmd/Ctrl+Shift+O`                    | Klasör aç                                                       |
| `Cmd/Ctrl+S` / `Cmd/Ctrl+Shift+S`     | Kaydet / Farklı kaydet                                          |
| `Cmd/Ctrl+P`                          | Hızlı aç                                                        |
| `Cmd/Ctrl+Shift+F`                    | Klasörde ara                                                    |
| `Cmd/Ctrl+Shift+N`                    | Notlar ve yorumlar                                              |
| `Cmd/Ctrl+E`                          | Canlı önizleme ile kaynak arasında geç                          |
| `Cmd/Ctrl+D`                          | Karşılaştır                                                     |
| `Cmd/Ctrl+B` / `I` / `K`              | Kalın / italik / bağlantı                                       |
| `Cmd/Ctrl+Alt+T`                      | Tablo başlat                                                    |
| Tabloda `Tab` / `Shift+Tab` / `Enter` | Sonraki hücre / önceki hücre / sonraki satır                    |
| `Cmd/Ctrl`+tıklama                    | Bağlantıyı, `[[belge bağlantısını]]` ya da `#etiketi` izle      |
| `Cmd/Ctrl +` / `-` / `0`              | Yakınlaştır / uzaklaştır / sıfırla                              |
| `Cmd/Ctrl+\`                          | Kenar çubuğunu göster ya da gizle                               |
| `F2`                                  | Kenar çubuğunda odaktaki dosyayı ya da klasörü yeniden adlandır |
| Görüntüleyicide `←` / `→` / `Esc`     | Önceki dosya / sonraki dosya / görüntüleyiciyi kapat            |

### Bilinen sınırlar

- Bağlantılar yalnızca uygulama içinde yapılan yeniden adlandırma ve taşımalarda, yalnızca açık klasördeki belgelerde yeniden yazılır. Açık belgenin bağlantıları yeniden yazıldığında belge yeniden yüklenir; bu, geri alma geçmişini boşaltır. Başka yerdeki bir tanıma başvuran bağlantılara ve mutlak yollara dokunulmaz.
- Dışa aktarımda `[[belge bağlantısı]]` bağlantı olarak değil, sözcükleri olarak yazılır; `#etiketler` olduğu gibi kalır. Etiket ve bağlanan belge listeleri, klasör açıldığında ve buradaki her kayıttan sonra okunur; bu arada başka bir programın yaptığı değişiklikler klasör yeniden açıldığında görünür. 3000'den fazla belge içeren klasörlerin tamamı okunmaz.
- Tablo düzenleme, satır başından başlayan tablolarda çalışır; alıntı ya da liste içindekilerde çalışmaz ve tabloyu sütunları hizalanmış olarak baştan yazar. Sütunlar karakter sayısına göre hizalanır; geniş karakterli yazılarda hizalama düzensiz görünebilir.
- Yazım denetimini sistemin web görünümü yapar: diller ve öneriler sistemindir; Windows ve Linux'ta burada denenemedi.
- Sürüm geçmişi bu bilgisayara özeldir ve eşitlenmez. Uygulama dışında yeniden adlandırılan ya da taşınan bir belgenin sürümleri eski adının altında kalır; silinen bir belgenin sürümleri silinmez. 4 MB'den büyük belgeler kopyalanmaz.
- Asistan için Claude Code'un kurulu ve oturumun açık olması gerekir; Senkron onu kurmaz. Yanıt sözcük sözcük değil, tamamlandığında görünür ve düz metin olarak gösterilir. Yalnızca açık belgenin geri dönülecek bir sürümü olur: asistanın değiştirdiği ya da oluşturduğu diğer dosyaların olmaz, sildiği dosya da gider. Kendi Claude Code ayarlarınızdaki kancalar, yönergeler ve izin kuralları bu çalıştırmalarda da geçerlidir; orada daha fazlasına izin veren kuralları Senkron geri almaz. Bir yanıtı durdurmak çalışmayı bitirir, ama o ana kadar yazdıkları kalır. Sohbetler klasör ya da uygulama kapatılınca saklanmaz. Yalnızca macOS'te denendi; Codex ve Grok henüz desteklenmiyor.
- Dosya gezgini olağan modunda Markdown dosyalarını ve içinde Markdown olan ya da hiçbir şey olmayan klasörleri listeler; yeni bir klasör, içinde yalnızca başka türde dosyalar kalınca bu listeden kaybolur ve "Tüm dosyalar" altında yeniden bulunur. Gizli dosyalar ile `node_modules` ve `target` klasörleri hiçbir modda listelenmez.
- Görüntüleyici, sistemin web görünümünün çizebildiğini ya da oynatabildiğini gösterir: PNG, JPEG, GIF, WebP, AVIF, SVG, BMP, ICO, HEIC ve TIFF resimleri, MP4, MOV, M4V, WebM ve OGV videoları, MP3, M4A, AAC, WAV, OGG, Opus ve FLAC sesleri; bunlardan hangilerinin gerçekten çalıştığı sisteme bağlıdır, işleyemediği dosyada bunu söyler. PDF, Word ve diğer dosyaların önizlemesi yoktur. Metin dosyaları düzenlemek için değil okumak için gösterilir: ilk 200.000 karakteri gösterilir, 64 MB'nin üstündekiler hiç gösterilmez. Hızlı aç, arama, etiketler ve bağlantılar yine yalnızca belgelerde çalışır. Belgelerdeki başka dosyalara giden bağlantılar yalnızca resim, video ve ses için izlenir. Video oynatma ve dosyayı klasöründe gösterme masaüstü kabuğunda çalışır; otomatik testler bunları denemez.
- Görsel araçları bilgisayarda duran PNG, JPEG, WebP, BMP ve AVIF dosyalarında çalışır; SVG, GIF, web görselleri ve belgenin içine veri olarak yazılmış görsellerde çalışmaz. WebP yalnızca sistemin web görünümü kodlayabiliyorsa yazılabilir; macOS'teki şu an kodlayamıyor, orada seçenek PNG ya da JPEG'dir. Düzenlemeden sonra özgün görsel klasörde kalır; onu sizin yerinize hiçbir şey silmez.
- Word dışa aktarımında formüller TeX kaynağı, Mermaid diyagramları kod olarak kalır; ikisi de çizilmez. Dipnotlar sayfa altında değil, belgenin sonunda listelenir. Web'deki görseller ile SVG, WebP ve AVIF görselleri gömülmez; yerlerine açıklamaları yazılır. Kod renklendirilmez.
- Notlar dışa aktarıma yalnızca seçenek açıkken girer; düz metne hiç girmez. Kod bloğu, formül ya da diyagram üzerindeki yorum orada işaretlenemez ve sondaki notlarla listelenir; kaçış karakteriyle yazılmış metindeki yorum, çevresindeki metin parçasının tümünü işaretler. Word yorumlarının yazarı "Senkron" olarak görünür. Word'ün bunları nasıl gösterdiği burada denetlenemedi: bu bilgisayarda Word yok. Bir yorum metnini sözcüklerinden yeniden bulur; yorum yapılan sözcüklerin kendisi başka bir programda değiştirilirse yorum korunur ama artık işaretlenmez. Belge açıkken not dosyası başka bir programca değiştirilirse, buradaki bir sonraki not değişikliği onun yerine yazılır. Bu sürümün okuyamadığı bir not dosyasına dokunulmaz ve o belge için notlar kapatılır. Çözülen notlar dışa aktarıma girmez. Tüm belgeler listesi not dosyalarını gösterildiğinde ve klasörün dosyaları değiştiğinde okur; bu arada başka bir programın yazdığı notlar ondan sonra görünür, okunamayan bir not dosyası ise ileti verilmeden atlanır.
- Yaklaşık 1 MB'den büyük belgelerin önizlemesi kısmen yapılır; kaynak modu tamamını gösterir.
- Görüntülenmiş karşılaştırma sözcük sözcük değil, blok blok çalışır.
- Tek bir dosyayı açmak, uygulamaya o dosyanın bütün klasörüne erişim verir.
- Açılan klasörün dışını gösteren sembolik bağlantılar reddedilir.

Geliştirme, test ve mimari bölümleri aşağıda İngilizcedir.

## Develop

Requires Node 24+ and Rust (install with [rustup](https://rustup.rs)).

```sh
npm install
npm run tauri dev     # desktop app
npm run dev           # browser preview with in-memory demo files
```

## Test

| Command                 | What it runs                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| `npm test`              | Unit and component tests (Vitest)                                                               |
| `npm run test:coverage` | The same, with coverage; fails below the thresholds in `vite.config.ts`                         |
| `npm run test:rust`     | Rust tests                                                                                      |
| `npm run coverage:rust` | Rust coverage for the core crate (needs `cargo-llvm-cov`); fails below 90% lines                |
| `npm run test:e2e`      | UI tests in WebKit and Chromium (Playwright; run `npx playwright install webkit chromium` once) |
| `npm run test:all`      | Type check plus everything above                                                                |

## Architecture

The rule that keeps the app testable: **logic never imports the shell.**

```
src/lib/core/        Pure TypeScript. No DOM, no Tauri. Unit tested, 90% coverage gate.
src/lib/platform/    port.ts is the one interface the UI uses to reach the host.
                     tauri.ts implements it for the desktop app;
                     memory.ts implements it in memory for tests and the browser preview.
src/lib/state/       Reactive app state. Takes a Platform, so tests pass the in-memory one.
src/lib/editor/      CodeMirror 6 wrapper. Needs a real browser, so Playwright covers it.
src/lib/editor/preview/   Live preview. compute.ts decides what to hide, style or replace
                     as plain data (unit tested); widgets.ts draws it (Playwright).
src/lib/ui/          Svelte components. Tested in jsdom with the editor stubbed.
e2e/                 Playwright tests against the built frontend on the in-memory platform.
src-tauri/crates/senkron-core/   Rust logic with no Tauri dependency. `cargo test`.
src-tauri/src/                   Tauri commands: thin wrappers around the core crate.
```

Adding a feature means: put the logic in `core` (TypeScript) or `senkron-core` (Rust) with tests, add what the UI needs to `Platform`, implement it in both adapters, then cover the flow in `e2e/`.

### Files stay untouched

Senkron never rewrites your Markdown. The editor works on the text as written; on save, the original line endings (LF or CRLF) and byte-order mark are restored, and the file is replaced atomically. A property test in `src/lib/core/text-format.test.ts` checks the round trip.

Notes and comments follow the same rule by living outside the document, in `<name>.notes.json` beside it. Each comment stores the place of its text together with the words and what surrounds them (`src/lib/core/notes.ts`), so it is found again after the document changed; while the document is open, the editor carries the marks through every edit (`src/lib/editor/notes.ts`).

### Links, tags and history

`src/lib/core/links.ts` finds every link, image and `[[document link]]` with the Markdown parser and rewrites only the addresses that must change after a move (`relink`), so the rest of each file stays byte for byte as it was. `src/lib/core/catalog.ts` reads what each document links to and how it is tagged; `src/lib/state/catalog.svelte.ts` keeps that for the open folder. `[[links]]` and `#tags` are part of the grammar (`src/lib/core/markdown/syntax.ts`), which is how code is left alone. Versions of documents are kept by `src-tauri/crates/senkron-core/src/history.rs` under the app's data folder, one folder per document path.

### Assistant

`src-tauri/crates/senkron-core/src/assistant.rs` decides where Claude Code is looked for (a desktop app does not inherit the shell's `PATH`), which arguments it is started with (file tools only, edits accepted, no MCP servers) and how its answer is read; the question goes in through standard input. `src/lib/state/assistant.svelte.ts` holds the conversation, and `App.svelte` saves the document before a question and reads the folder again after the answer.

### Live preview

Markdown renders in place while the cursor is elsewhere and shows its source when the cursor reaches it. Rendering only decorates the text; it never edits it. Known limits: display math (`$$...$$`) cannot contain blank lines, and tables or diagrams nested in a quote or list stay as source.

### Export

`src/lib/core/export/render.ts` turns Markdown into an HTML fragment with unified (remark + rehype). The result needs no scripts: code is highlighted at export time, math becomes MathML, mermaid diagrams become inline SVG and local images are embedded as data URIs. The same fragment feeds the HTML file, the print/PDF view and the rich-text clipboard. Raw HTML inside the Markdown is dropped, and images on the web stay as links.

### Languages

Interface text lives in `src/lib/core/locales/`, one file per language. English (`en.ts`) is the reference; a test checks that every other file has the same keys and placeholders. To add a language, copy a file, translate it and list it in `locales/index.ts`. Languages with more than two plural forms add keys such as `stats.words.few`. The app follows the system language until one is picked in the status bar.

## Roadmap

1. Scaffold, open/save, folder sidebar with file operations, test architecture — **done**
2. Live preview: headings, emphasis, links, images, code, lists and task lists, quotes, tables, KaTeX math, Mermaid diagrams — **done**
3. Export: single-file HTML, Word (.docx), PDF through the print dialog, plain text, copy as rich text — **done**; a Typst PDF engine still to come
4. Image tools: paste and drag-drop, resize, crop, convert, compress — **done**
5. Assistant: Claude Code in the sidebar — **done**; Codex and other command-line agents, streamed answers, and AI enhance through a local HTTP endpoint still to come
6. Import: HTML and paste, DOCX, CSV/XLSX, URL, basic PDF
7. Optional pandoc formats, slides, local-model text tools, signed releases

## License

[MIT](LICENSE)
