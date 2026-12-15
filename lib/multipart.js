const path = require("path");
const crypto = require("crypto");

const ALLOWED_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v"]);

function parseMultipart(req, maxBytes = 150 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || "";
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      reject(new Error("Geçersiz multipart isteği"));
      return;
    }
    const boundary = match[1] || match[2];
    const chunks = [];
    let total = 0;

    req.on("data", chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Dosya boyutu 150 MB sınırını aşıyor"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("error", reject);

    req.on("end", () => {
      try {
        const buffer = Buffer.concat(chunks);
        const delimiter = Buffer.from(`--${boundary}`);
        const fields = {};
        const files = [];

        let pos = buffer.indexOf(delimiter);
        while (pos !== -1) {
          const next = buffer.indexOf(delimiter, pos + delimiter.length);
          if (next === -1) break;

          let part = buffer.slice(pos + delimiter.length, next);
          if (part.slice(0, 2).toString() === "\r\n") part = part.slice(2);
          if (part.slice(-2).toString() === "\r\n") part = part.slice(0, -2);

          const headerEnd = part.indexOf("\r\n\r\n");
          if (headerEnd !== -1) {
            const rawHeaders = part.slice(0, headerEnd).toString("utf8");
            const body = part.slice(headerEnd + 4);
            const nameMatch = rawHeaders.match(/name="([^"]+)"/);
            const fileMatch = rawHeaders.match(/filename="([^"]*)"/);
            if (nameMatch) {
              const fieldName = nameMatch[1];
              if (fileMatch && fileMatch[1]) {
                const origName = path.basename(fileMatch[1]);
                const ext = path.extname(origName).toLowerCase();
                files.push({
                  fieldName,
                  originalName: origName,
                  ext,
                  safeName: `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`,
                  data: body
                });
              } else {
                fields[fieldName] = body.toString("utf8");
              }
            }
          }
          pos = next;
        }
        resolve({ fields, files });
      } catch (err) {
        reject(err);
      }
    });
  });
}

module.exports = { parseMultipart, ALLOWED_VIDEO_EXTS };
