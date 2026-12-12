# Local Voice

Live English dictation for desktop Chrome. Speak into a website text box and watch the draft update as you talk. Whisper runs on your computer. The models are included in the download, so dictation works offline.

**[Download Local Voice 0.2.0 for Chrome](https://github.com/Augusv5/local-voice/releases/download/v0.2.0/LocalVoice-0.2.0.zip)** · 130 MB · Universal Beta

### Install

1. Download the release above and extract it to a folder you can leave in place. GitHub’s **Code → Download ZIP** contains the developer files and omits the models.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Click **Enable microphone**, choose **Allow** in Chrome and use **Try dictation** to check your setup.

### Dictate

Click a website text field and click the blue waveform icon, or press **Alt + Shift + V** (**Option + Shift + V** on Mac). Wait for the listening indicator, then speak. Press **Enter** or use the shortcut again to finish. **Escape** stops and keeps the current draft. Review the text before sending.

Pin the extension for easy access. If the shortcut is taken, change it at `chrome://extensions/shortcuts`. Right-click the icon and open **Options** to save personal spellings or enable spoken punctuation.

![Local Voice practice screen](docs/practice.png)

### Compatibility

Designed for Chrome 121+ on Windows, macOS and Linux. This beta has not been validated on all three platforms. Automated checks used sample audio and simulated Chrome APIs. Hardware acceleration depends on browser and driver support.

- **Automatic** tries Whisper Base.en with a WebGPU audio encoder and CPU decoder. It falls back to Tiny.en on CPU.
- **Fast** uses Tiny.en on CPU. **Accuracy** uses Base.en on CPU.
- Pause naturally between sentences. Sessions end after two minutes or around 30 seconds of continuous speech without a suitable pause.
- Standard text boxes and simple editable areas work best. Browser pages, password fields, nested frames and some custom editors are unsupported.

### Privacy

Audio stays on your computer. Websites can read inserted words, including drafts, as soon as they appear. [Read the privacy policy](PRIVACY.md).

### Build from source

Run `python3 build.py` with Python 3.10+ and an internet connection. The script downloads the pinned browser runtime and models, checks SHA-256 hashes and writes a loadable ZIP under `dist/`. For a fully offline build, run `python3 build.py --assets-from /path/to/LocalVoice-0.2.0.zip` instead. Use `--out another-folder` for a new build when the output exists.

The [extension source](extension/) includes the [third-party license notices](extension/licenses/) and [component sources](extension/licenses/SOURCES.txt).

[Report a bug](https://github.com/Augusv5/local-voice/issues). Include your OS, Chrome version, engine mode and steps to reproduce. Please leave out private recordings and sensitive transcripts.
