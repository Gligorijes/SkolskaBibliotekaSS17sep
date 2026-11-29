-- Kanonski članski broj: velika slova, bez QR prefiksa.
-- Indeks je namerno van Drizzle šeme (kao i FTS/trigram indeksi nad knjigama),
-- jer SQL izraz nad kolonom nije deo snapshot mehanizma ovog projekta.
UPDATE users
SET member_number = upper(member_number)
WHERE member_number IS NOT NULL AND member_number <> upper(member_number);

CREATE UNIQUE INDEX IF NOT EXISTS users_member_number_upper_idx
ON users (upper(member_number))
WHERE member_number IS NOT NULL;
