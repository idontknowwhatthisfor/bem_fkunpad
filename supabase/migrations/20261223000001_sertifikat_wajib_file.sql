-- Certificate numbers now need the certificate file: SAK checks the certificate itself
-- before giving it a number. ajukan_dokumen already refuses a submission without a file
-- (first round or revision) when butuh_file is set.
update public.jenis_dokumen set butuh_file = true where kode = 'SERT';
