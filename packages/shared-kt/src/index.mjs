// The Kotlin/JS library. `gradlew :shared:syncWeb` writes ../dist.
import { SpeechText as SpeechTextObject } from '../dist/lola-shared.mjs';
export { TutorEngineJs, PronunciationScorerJs } from '../dist/lola-shared.mjs';
export const SpeechText = SpeechTextObject.getInstance();
