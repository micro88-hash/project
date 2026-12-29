"""Folders of the tools. The Android project is only read here, never written."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# LolaSpeakProj/LolaSpeak, seen from LolaSpeakProj/web&pc/project; or the folder in LOLA_ANDROID
ANDROID = Path(os.environ.get("LOLA_ANDROID") or ROOT.parents[1] / "LolaSpeak").resolve()
