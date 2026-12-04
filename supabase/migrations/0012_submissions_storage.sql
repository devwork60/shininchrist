-- Milestone 2: private storage for teacher application documents (CV and cover letter).
--
-- The 'submissions' bucket was created in 0001 but nothing has used it so far: it has no size limit, accepts any file
-- type and has no insert policy. This tightens it:
--   * stays PRIVATE (no public URLs, ever);
--   * 5 MB per file (the website itself accepts 4 MB, because Vercel rejects larger request bodies);
--   * PDF and DOCX only (legacy .doc is left out on purpose: it can carry macros and admins open these files).
-- Applicants may ADD files only inside their own application folder:
--     teacher-applications/<user id>/<application id>/cv-<uuid>.<pdf|docx>
--     teacher-applications/<user id>/<application id>/cover-letter-<uuid>.<pdf|docx>
-- There is no select / update / delete policy for applicants or teachers, so nobody but the server can change or remove
-- a file, an applicant cannot read any file (not even their own), and teachers cannot read any. Admins already read
-- the 'submissions' bucket through "admins read private files" (0002); the website hands them short-lived signed links.
-- The server (which connects as a role that bypasses these rules) remains the main check: it validates the file type and
-- content, the size, and that the application belongs to the signed-in user, and it builds the path itself.
--
-- To undo: drop the policy below and set the bucket's file_size_limit / allowed_mime_types back to null.

begin;

-- Safety: this migration assumes the bucket is still unused. Stop if it already holds files.
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'submissions') then
    raise exception 'submissions bucket already contains files; review them before applying 0012';
  end if;
  if not exists (select 1 from storage.buckets where id = 'submissions') then
    raise exception 'submissions bucket is missing';
  end if;
end $$;

update storage.buckets
   set public = false,
       file_size_limit = 5242880,                                          -- 5 MB
       allowed_mime_types = array[
         'application/pdf',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
       ]
 where id = 'submissions';

create policy "applicants upload own teacher application files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = 'teacher-applications'
    and (storage.foldername(name))[2] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 3
    and name ~ '^teacher-applications/[0-9a-f-]{36}/[0-9a-f-]{36}/(cv|cover-letter)-[0-9a-f-]{36}\.(pdf|docx)$'
  );

commit;
