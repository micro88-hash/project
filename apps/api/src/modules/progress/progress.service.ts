import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { User, UserDocument } from "../auth/schemas/user.schema";
import { LearningProgress, LearningProgressDocument, RowData } from "./schemas/learning-progress.schema";

export type Change = { kind: string; key: string; data: RowData | null };

/** More rows than one saving can have, so that a page never ends in the middle of a saving. */
const PAGE = 2000;
const MAX_CHANGES = 500;
const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

@Injectable()
export class ProgressService {
  /** The last job of each learner. One after the other: nobody reads a saving that is half done. */
  private readonly jobs = new Map<string, Promise<unknown>>();

  constructor(
    @InjectModel(LearningProgress.name) private readonly rows: Model<LearningProgressDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {}

  /** What was saved after a revision, the oldest first. */
  load(userId: string, after: number): Promise<{ changes: Change[]; revision: number; more: boolean }> {
    return this.oneByOne(userId, async () => {
      const user = await this.users.findById(userId).select("progressRevision").lean().exec();
      const current = user?.progressRevision ?? 0;
      const found = await this.rows.find({ userId: new Types.ObjectId(userId), revision: { $gt: after } })
        .sort({ revision: 1 }).limit(PAGE + 1).lean().exec();
      const more = found.length > PAGE;
      const last = found.at(-1)?.revision;
      const page = more ? found.filter((row) => row.revision !== last) : found;
      return {
        changes: page.map(({ kind, key, data }) => ({ kind, key, data: data ?? null })),
        revision: more ? page.at(-1)!.revision : current,
        more,
      };
    });
  }

  /** `base`: the last revision that the device knows. When another device saved since, it has to load first. */
  save(userId: string, base: number, input: unknown): Promise<{ revision: number }> {
    const changes = this.check(input);
    return this.oneByOne(userId, async () => {
      const now = new Date();
      const condition = base === 0 ? { $in: [0, null] } : base;
      const user = await this.users.findOneAndUpdate(
        { _id: userId, progressRevision: condition },
        { $inc: { progressRevision: 1 }, $set: { progressSavedAt: now } },
        { new: true },
      ).select("progressRevision").lean().exec();
      if (!user) throw new ConflictException("Another device saved in between.");

      const owner = new Types.ObjectId(userId);
      const revision = user.progressRevision;
      await this.rows.bulkWrite(changes.map(({ kind, key, data }) => ({
        updateOne: { filter: { userId: owner, kind, key }, update: { $set: { data, revision, savedAt: now } }, upsert: true },
      })), { ordered: false });
      return { revision };
    });
  }

  private oneByOne<T>(userId: string, job: () => Promise<T>): Promise<T> {
    const result = (this.jobs.get(userId) ?? Promise.resolve()).then(job, job);
    const end = result.catch(() => undefined).then(() => { if (this.jobs.get(userId) === end) this.jobs.delete(userId); });
    this.jobs.set(userId, end);
    return result;
  }

  /** Only flat rows of numbers and texts: nothing that MongoDB could read as an operator. */
  private check(input: unknown): Change[] {
    if (!Array.isArray(input) || input.length === 0 || input.length > MAX_CHANGES) {
      throw new BadRequestException(`Between 1 and ${MAX_CHANGES} changes can be saved at once.`);
    }
    return input.map((change: unknown) => {
      const { kind, key, data } = (change ?? {}) as Partial<Change>;
      const fine = typeof kind === "string" && NAME.test(kind) && typeof key === "string" && key.length > 0 && key.length <= 300 &&
        (data === null || (typeof data === "object" && !Array.isArray(data) && Object.entries(data).every(([name, value]) =>
          NAME.test(name) && (value === null || typeof value === "string" || (typeof value === "number" && Number.isFinite(value))))));
      if (!fine) throw new BadRequestException("A change is not valid.");
      return { kind, key, data };
    });
  }
}
