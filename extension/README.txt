LOCAL VOICE  /  UNIVERSAL BETA  0.2.0
Live English dictation in desktop Chrome for Windows, macOS and Linux

TRY THIS BUILD
1. Extract the ZIP to a new folder you can leave in place.
2. In Chrome, visit chrome://extensions, turn on Developer mode, choose Load
   unpacked, then choose the folder containing manifest.json.
3. Choose Enable microphone, then Allow in Chrome. If your system also asks
   whether Chrome may use the microphone, grant it for dictation.
4. Choose Try dictation and speak. Choose Finish dictation or press Enter.
   Close the setup tab when you're ready. The extension stays installed.

EVERYDAY USE
Click an ordinary website text box without selecting any text. Press
Alt+Shift+V (Option+Shift+V on Mac) or click the blue waveform icon.
Use the same shortcut, the icon or Enter to finish. Escape stops and
leaves any draft already inserted. Your next Enter may submit a message.
Wait for the listening indicator before speaking. Words can change while
you speak. Review the final line before sending it.

The shortcut shown in Options is the one Chrome actually assigned. Change
it at chrome://extensions/shortcuts if another shortcut conflicts. Pin the
blue waveform from Chrome's Extensions menu for one-click access.
This build has its own identity and shortcut. The original green Linux
extension can stay installed. Avoid starting both at the same time.

LIMITS
English only. The session ends after two minutes or about 30 seconds of
uninterrupted speech without a suitable pause. Pause naturally between
sentences. The first transcription after idle time can take a few seconds.
Works best in standard text boxes and simple editable text on http(s)
websites. Protected browser pages, address bar, password fields, nested
frames and some custom editors are unsupported. Keep the cursor in place.
Dictation accuracy varies. Review names, dates, numbers and punctuation.

PREFERENCES
Right-click the icon and open Options. Automatic tries Whisper Base.en
with a WebGPU audio encoder and CPU decoder. If WebGPU is unavailable it
uses Tiny.en on the CPU. Fast selects Tiny.en directly. Accuracy selects
Base.en on CPU. An engine error triggers a retry on Tiny.en with a single
CPU thread. The engine is released after three idle minutes.
If access is blocked, check Chrome's microphone permission and system
privacy settings. Reopen Options. Try Fast mode if a device struggles.

PRIVACY
Microphone audio is processed on this computer. The extension does not
send audio, text or preferences to a server. It stores microphone setup
state, preferences and personal spellings in local Chrome extension storage.
Audio and draft text are handled in memory. Practice text remains visible
until a new practice session or page reload. Words inserted into a website
are available to that website, including partial drafts. Sites may transmit
or save their own form contents. Avoid entering sensitive content there.
No account, helper, interpreter, model download or cloud API is required.

RELEASE STATUS
Unpublished development build. Chrome Web Store review and physical
Windows, macOS and Linux browser trials remain pending. The app code,
model files and browser runtime are all included. See licenses/SOURCES.txt.
