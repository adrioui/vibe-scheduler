export class TaskFailedPermanentlyEvent {
  constructor(
    public readonly taskId: string,
    public readonly taskName: string,
    public readonly maxRetry: number,
  ) {}
}
