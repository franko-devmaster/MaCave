import { TestBed } from '@angular/core/testing';
import { MaCaveDb } from '../db/schema';
import { createTestDb, provideTestDb } from '../testing/test-db';
import { ThumbnailService } from './thumbnail.service';

describe('ThumbnailService', () => {
  let db: MaCaveDb;
  let sut: ThumbnailService;

  beforeEach(() => {
    db = createTestDb();
    TestBed.configureTestingModule({ providers: [provideTestDb(db)] });
    sut = TestBed.inject(ThumbnailService);
    URL.createObjectURL = vi.fn().mockReturnValue('blob:vignette');
  });

  afterEach(async () => {
    await db.delete();
    vi.restoreAllMocks();
  });

  it('url when the thumbnail is already stored should serve it without drawing again', async () => {
    await db.photos.put({ id: 'p1', bytes: new ArrayBuffer(1), mediaType: 'image/jpeg', width: 1, height: 1, createdAt: '', thumbnail: new Uint8Array([7]).buffer });

    expect(await sut.url('p1')).toBe('blob:vignette');
    expect(await sut.url('p1')).toBe('blob:vignette');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('url for a missing photo or a PDF should be null', async () => {
    await db.photos.put({ id: 'pdf', bytes: new ArrayBuffer(1), mediaType: 'application/pdf', width: 0, height: 0, createdAt: '' });

    expect(await sut.url('absente')).toBeNull();
    expect(await sut.url('pdf')).toBeNull();
  });

  it('url when the image cannot be decoded should be null and store nothing', async () => {
    await db.photos.put({ id: 'p2', bytes: new ArrayBuffer(1), mediaType: 'image/jpeg', width: 1, height: 1, createdAt: '' });

    expect(await sut.url('p2')).toBeNull();
    expect((await db.photos.get('p2'))?.thumbnail).toBeUndefined();
  });
});
