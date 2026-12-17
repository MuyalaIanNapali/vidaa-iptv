(function (global) {
  "use strict";
  function parseAttributes(line) {
    const attrs = {};
    const re = /([A-Za-z0-9_-]+)="([^"]*)"/g;
    let match;
    while ((match = re.exec(line)) !== null) attrs[match[1].toLowerCase()] = match[2];
    return attrs;
  }

  function parseM3U(text) {
    const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
    const channels = [];
    let pending = null;

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;

      if (line.startsWith("#EXTINF")) {
        const comma = line.indexOf(",");
        const meta = comma >= 0 ? line.slice(0, comma) : line;
        const name = comma >= 0 ? line.slice(comma + 1).trim() : "Unknown channel";
        const attrs = parseAttributes(meta);
        pending = {
          name: name || attrs["tvg-name"] || "Unknown channel",
          logo: attrs["tvg-logo"] || "",
          group: attrs["group-title"] || "Uncategorised",
          tvgId: attrs["tvg-id"] || ""
        };
      } else if (!line.startsWith("#") && pending) {
        if (/^https?:\/\//i.test(line)) {
          channels.push({ ...pending, url: line, id: channels.length });
        }
        pending = null;
      }
    }
    return channels;
  }

  global.M3UParser = { parseM3U };
})(window);
