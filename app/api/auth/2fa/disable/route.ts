export async function POST() {
  return Response.json({ error: "2FA je trenutno isključena u lokalnom režimu." }, { status: 403 });
}
