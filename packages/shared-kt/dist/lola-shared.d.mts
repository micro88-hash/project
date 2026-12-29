type Nullable<T> = T | null | undefined
declare function KtSingleton<T>(): T & (abstract new() => any);
export declare interface TensorJs {
    readonly name: string;
    readonly dims: Array<number>;
    readonly ints?: Nullable<Int32Array>;
    readonly floats?: Nullable<Float32Array>;
}
export declare interface OnnxSessionJs {
    readonly inputNames: Array<string>;
    run(inputs: Array<TensorJs>): Promise<TensorJs>;
    close(): void;
}
export declare interface OnnxFactoryJs {
    open(path: string, threads: number): Promise<OnnxSessionJs>;
}
export declare class TutorEngineJs {
    constructor(onnx: OnnxFactoryJs);
    putFile(path: string, bytes: Int8Array): void;
    init(tablesJson: string, customFilesJson: string, modelsDir: string, threads: number, vectors: Nullable<Int8Array>): Promise<string>;
    takeNewVectors(): Nullable<Int8Array>;
    hasScenario(scenarioId: string): boolean;
    scenarioTopic(scenarioId: string): string;
    start(paramsJson: string, contextJson: string): Promise<string>;
    turn(stateJson: string, learnerText: string, contextJson: string): Promise<string>;
    checkGrammar(text: string, contextJson: string): Promise<Nullable<string>>;
    close(): void;
}
/** @deprecated $metadata$ is used for internal purposes, please don't use it in your code, because it can be removed at any moment */
export declare namespace TutorEngineJs.$metadata$ {
    const constructor: abstract new () => TutorEngineJs;
}
export declare class PronunciationScorerJs {
    constructor(onnx: OnnxFactoryJs);
    init(modelPath: string, tokensText: string, threads: number): Promise<void>;
    score(pcm: Float32Array, transcription: string): Promise<string>;
}
/** @deprecated $metadata$ is used for internal purposes, please don't use it in your code, because it can be removed at any moment */
export declare namespace PronunciationScorerJs.$metadata$ {
    const constructor: abstract new () => PronunciationScorerJs;
}
export declare abstract class SpeechText {
    static readonly getInstance: () => typeof SpeechText.$metadata$.type;
    private constructor();
}
/** @deprecated $metadata$ is used for internal purposes, please don't use it in your code, because it can be removed at any moment */
export declare namespace SpeechText.$metadata$ {
    abstract class type extends KtSingleton<constructor>() {
        private constructor();
    }
    abstract class constructor {
        forTts(text: string): string;
        hint(message: string, task: string): string;
        prepareForAsr(pcm: Float32Array, sampleRate: number): Float32Array;
        wavEncode(pcm: Float32Array, sampleRate: number): Int8Array;
        wavSamples(bytes: Int8Array): Float32Array;
        wavSampleRate(bytes: Int8Array): number;
        compare(recognized: string, target: Nullable<string>, withNativeness: boolean, goalText: Nullable<string>): string;
        compareCorrection(recognized: string, corrected: Nullable<string>, natural: Nullable<string>, target: Nullable<string>, withNativeness: boolean, goalText: Nullable<string>): string;
        private constructor();
    }
}