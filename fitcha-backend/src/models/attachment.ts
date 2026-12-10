export class Attachment {
  constructor(
    readonly id: number,
    readonly bugId: number,
    readonly fileName: string,
    readonly contentType: string,
    readonly sizeBytes: number,
    readonly uploadedById: string,
    readonly uploadedAt: Date,
  ) {}

  isImage(): boolean {
    return this.contentType.startsWith("image/");
  }

  toView() {
    return { id: this.id, name: this.fileName, size: this.sizeBytes };
  }
}
