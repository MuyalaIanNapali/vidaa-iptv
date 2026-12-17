(function () {
  "use strict";
  const PLAYLIST_URL = "https://iptv-org.github.io/iptv/index.m3u";
  const els = {
    status: document.getElementById("status"),
    categories: document.getElementById("categories"),
    allCount: document.getElementById("allCount"),
    channelList: document.getElementById("channelList"),
    channelCount: document.getElementById("channelCount"),
    categoryTitle: document.getElementById("categoryTitle"),
    categoryEyebrow: document.getElementById("categoryEyebrow"),
    search: document.getElementById("searchInput"),
    video: document.getElementById("video"),
    playerMessage: document.getElementById("playerMessage"),
    playingTitle: document.getElementById("playingTitle"),
    streamState: document.getElementById("streamState"),
    playerPanel: document.getElementById("playerPanel")
  };

  let channels = [];
  let filtered = [];
  let activeCategory = "all";
  let selectedIndex = 0;
  let currentChannel = null;
  let hls = null;

  function setStatus(message) { els.status.textContent = message; }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  async function loadPlaylist() {
    setStatus("Loading playlist…");
    els.channelList.innerHTML = '<div class="empty-state">Downloading the iptv-org playlist…</div>';
    try {
      const response = await fetch(PLAYLIST_URL, { cache: "no-store" });
      if (!response.ok) throw new Error("Playlist request failed: HTTP " + response.status);
      const text = await response.text();
      channels = M3UParser.parseM3U(text);
      if (!channels.length) throw new Error("No valid HTTP stream entries were found.");
      buildCategories();
      applyFilters();
      setStatus(channels.length.toLocaleString() + " channels loaded");
    } catch (error) {
      console.error(error);
      setStatus("Playlist could not load");
      els.channelList.innerHTML = '<div class="empty-state">Could not load the playlist.<br><br>' +
        escapeHtml(error.message) +
        '<br><br>Check the TV internet connection, date/time and whether the TV browser permits this request.</div>';
    }
  }

  function buildCategories() {
    const counts = new Map();
    channels.forEach(ch => counts.set(ch.group, (counts.get(ch.group) || 0) + 1));
    const groups = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    els.allCount.textContent = channels.length.toLocaleString();
    els.categories.innerHTML = '<button class="category active" data-category="all">All channels <span>' +
      channels.length.toLocaleString() + '</span></button>';
    groups.forEach(([group, count]) => {
      const button = document.createElement("button");
      button.className = "category";
      button.dataset.category = group;
      button.innerHTML = '<span class="category-name">' + escapeHtml(group) +
        '</span><span>' + count.toLocaleString() + '</span>';
      els.categories.appendChild(button);
    });
    els.categories.querySelectorAll(".category").forEach(button => {
      button.addEventListener("click", () => {
        activeCategory = button.dataset.category;
        selectedIndex = 0;
        updateActiveCategory();
        applyFilters();
      });
    });
  }

  function updateActiveCategory() {
    els.categories.querySelectorAll(".category").forEach(button =>
      button.classList.toggle("active", button.dataset.category === activeCategory));
    const active = els.categories.querySelector(".category.active");
    const label = active ? active.querySelector(".category-name")?.textContent || "All channels" : "All channels";
    els.categoryTitle.textContent = label;
    els.categoryEyebrow.textContent = "LIVE TELEVISION";
  }

  function applyFilters() {
    const query = els.search.value.trim().toLowerCase();
    filtered = channels.filter(ch => {
      const categoryMatch = activeCategory === "all" || ch.group === activeCategory;
      const searchMatch = !query || (ch.name + " " + ch.group + " " + ch.tvgId).toLowerCase().includes(query);
      return categoryMatch && searchMatch;
    });
    selectedIndex = Math.max(0, Math.min(selectedIndex, filtered.length - 1));
    renderChannels();
  }

  function renderChannels() {
    els.channelCount.textContent = filtered.length.toLocaleString() + " channels";
    if (!filtered.length) {
      els.channelList.innerHTML = '<div class="empty-state">No channels match your search.</div>';
      return;
    }
    const fragment = document.createDocumentFragment();
    filtered.forEach((channel, index) => {
      const button = document.createElement("button");
      button.className = "channel" + (index === selectedIndex ? " selected" : "");
      button.type = "button";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", index === selectedIndex ? "true" : "false");
      const logo = channel.logo
        ? '<img class="channel-logo" src="' + escapeHtml(channel.logo) + '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'logo-fallback\',textContent:\'TV\'}))">'
        : '<span class="logo-fallback">TV</span>';
      button.innerHTML = logo + '<span class="channel-meta"><span class="channel-name">' +
        escapeHtml(channel.name) + '</span><span class="channel-group">' +
        escapeHtml(channel.group) + '</span></span><span class="channel-arrow">›</span>';
      button.addEventListener("mouseenter", () => { selectedIndex = index; updateSelectedStyle(); });
      button.addEventListener("click", () => playChannel(channel));
      fragment.appendChild(button);
    });
    els.channelList.replaceChildren(fragment);
    updateSelectedStyle();
    const selected = els.channelList.children[selectedIndex];
    if (selected && selected.scrollIntoView) selected.scrollIntoView({ block: "nearest" });
  }

  function updateSelectedStyle() {
    [...els.channelList.children].forEach((node, index) => {
      node.classList.toggle("selected", index === selectedIndex);
      node.setAttribute("aria-selected", index === selectedIndex ? "true" : "false");
    });
  }

  function stopPlayback() {
    if (hls) { hls.destroy(); hls = null; }
    els.video.pause();
    els.video.removeAttribute("src");
    els.video.load();
    currentChannel = null;
    els.playingTitle.textContent = "Select a channel";
    els.streamState.textContent = "No stream selected";
    els.playerMessage.classList.remove("hidden");
  }

  async function playChannel(channel) {
    currentChannel = channel;
    els.playingTitle.textContent = channel.name;
    els.streamState.textContent = "Connecting…";
    els.playerMessage.classList.add("hidden");
    if (hls) { hls.destroy(); hls = null; }
    els.video.pause();
    els.video.removeAttribute("src");
    els.video.load();

    const url = channel.url;
    const isHls = /\.m3u8($|[?#])/i.test(url) || /m3u8/i.test(url);

    try {
      if (isHls && window.Hls && Hls.isSupported()) {
        hls = new Hls({ enableWorker: false, lowLatencyMode: false });
        hls.loadSource(url);
        hls.attachMedia(els.video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          els.streamState.textContent = "Playing";
          els.video.play().catch(() => { els.streamState.textContent = "Press Play to start"; });
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) els.streamState.textContent = "Stream error – try another channel";
        });
      } else {
        // Native HLS or direct media playback (preferred on many TV browsers).
        els.video.src = url;
        const result = els.video.play();
        if (result && result.catch) result.catch(() => {
          els.streamState.textContent = "Press Play; stream may be unsupported";
        });
        els.streamState.textContent = "Loading stream…";
      }
      els.playerPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch (error) {
      console.error(error);
      els.streamState.textContent = "Unable to play this stream";
      els.playerMessage.classList.remove("hidden");
    }
  }

  function moveSelection(delta) {
    if (!filtered.length) return;
    selectedIndex = Math.max(0, Math.min(filtered.length - 1, selectedIndex + delta));
    updateSelectedStyle();
    const selected = els.channelList.children[selectedIndex];
    if (selected) selected.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("keydown", event => {
    const tag = document.activeElement && document.activeElement.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA";
    if (event.key === "Escape" || event.key === "Backspace") {
      if (document.activeElement === els.search && els.search.value) {
        els.search.value = ""; applyFilters(); event.preventDefault();
      } else if (currentChannel) {
        stopPlayback(); event.preventDefault();
      }
      return;
    }
    if (typing) return;
    if (event.key === "ArrowDown") { moveSelection(1); event.preventDefault(); }
    else if (event.key === "ArrowUp") { moveSelection(-1); event.preventDefault(); }
    else if (event.key === "Enter" || event.key === "OK") {
      if (filtered[selectedIndex]) playChannel(filtered[selectedIndex]);
      event.preventDefault();
    } else if (event.key === "f" || event.key === "F") {
      toggleFullscreen(); event.preventDefault();
    }
  });

  function toggleFullscreen() {
    const target = els.video;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    } else if (target.webkitEnterFullscreen) {
      target.webkitEnterFullscreen();
    } else {
      els.streamState.textContent = "Full screen is not supported by this browser";
    }
  }

  els.search.addEventListener("input", () => { selectedIndex = 0; applyFilters(); });
  document.getElementById("reloadBtn").addEventListener("click", loadPlaylist);
  document.getElementById("fullscreenBtn").addEventListener("click", toggleFullscreen);
  document.getElementById("closePlayerBtn").addEventListener("click", stopPlayback);
  els.video.addEventListener("playing", () => { els.streamState.textContent = "Playing"; });
  els.video.addEventListener("waiting", () => { els.streamState.textContent = "Buffering…"; });
  els.video.addEventListener("error", () => {
    if (currentChannel) els.streamState.textContent = "Playback failed – stream may be offline or unsupported";
  });

  loadPlaylist();
})();
