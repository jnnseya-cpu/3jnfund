import { getDb, schema } from '@3jn/backend/db';
import { route, json, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { ALLOWED_TYPES, FILE_PURPOSES, MAX_VIDEO_BYTES, PUBLIC_PURPOSES, fileUrl, maxBytesFor, sniffType, type FilePurpose } from '@3jn/backend/files';

/** Multipart upload: fields `file` and `purpose`. Returns { id, url }. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`upload:${user.id}`, 30, 60 * 60_000);

  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_VIDEO_BYTES + 64 * 1024) throw new ApiError(413, 'Files must be 50 MB or smaller.', 'TOO_LARGE');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, 'Expected a file upload.');
  }
  const purpose = String(form.get('purpose') ?? '') as FilePurpose;
  if (!FILE_PURPOSES.includes(purpose)) throw new ApiError(400, 'Unknown upload purpose.');
  const file = form.get('file');
  if (!(file instanceof File)) throw new ApiError(400, 'No file was attached.');
  if (file.size === 0) throw new ApiError(400, 'The file is empty.');
  const limit = maxBytesFor(purpose);
  if (file.size > limit) throw new ApiError(413, `${purpose === 'project_video' ? 'Videos' : 'Files'} must be ${limit / 1024 / 1024} MB or smaller.`, 'TOO_LARGE');

  const data = Buffer.from(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type || !ALLOWED_TYPES[purpose].includes(type)) {
    throw new ApiError(415, purpose === 'project_video'
      ? 'Please upload an MP4, WebM or MOV video.'
      : purpose === 'kyc' || purpose === 'project_document' || purpose === 'royalty_evidence' || purpose === 'requested_document'
        ? 'Please upload a JPG, PNG, WebP or PDF file.'
        : 'Please upload a JPG, PNG or WebP image.', 'UNSUPPORTED_TYPE');
  }

  const [row] = await getDb()
    .insert(schema.files)
    .values({
      ownerId: user.id,
      purpose,
      filename: (file.name || 'upload').replace(/[^\w.\- ]+/g, '_').slice(0, 200),
      contentType: type,
      size: data.length,
      isPublic: PUBLIC_PURPOSES.includes(purpose),
      data,
    })
    .returning({ id: schema.files.id });

  return json({ id: row.id, url: fileUrl(row.id) }, 201);
});
