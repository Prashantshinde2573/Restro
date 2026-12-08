// Restropi → Google Drive backups.
// 1. Put the ID of your "Restropi Backups" folder below (the last part of the folder's link).
// 2. Put a long random secret below; put the same one in Vercel as GDRIVE_SCRIPT_SECRET.
// 3. Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → Deploy.
//    Copy the web app URL (ends with /exec) into Vercel as GDRIVE_SCRIPT_URL.
const FOLDER_ID = "PASTE_FOLDER_ID_HERE";
const SECRET = "PASTE_THE_SAME_SECRET_AS_IN_VERCEL";

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    if (!p || p.secret !== SECRET) return out({ ok: false, error: "not allowed" });
    const name = String(p.name || "").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120);
    const week = String(p.week || "").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 60);
    if (!name || !week || !p.data) return out({ ok: false, error: "missing file" });
    const root = DriveApp.getFolderById(FOLDER_ID);
    const weeks = root.getFoldersByName(week);
    const dir = weeks.hasNext() ? weeks.next() : root.createFolder(week);
    const old = dir.getFilesByName(name);
    while (old.hasNext()) old.next().setTrashed(true);
    dir.createFile(Utilities.newBlob(Utilities.base64Decode(p.data), "application/gzip", name));
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err).slice(0, 200) });
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
