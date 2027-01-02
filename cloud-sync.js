(async function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const CONFIG_KEY = "PA_PROSPECT_CLOUD_CONFIG_V1";
  const ACTIVE_WORKSPACE_KEY = "PA_PROSPECT_ACTIVE_WORKSPACE_V1";
  const STORAGE_KEY = "powersAssetsProspectDesk.v1";
  let client = null;
  let config = null;
  let session = null;
  let workspaces = [];
  let activeWorkspaceId = localStorage.getItem(ACTIVE_WORKSPACE_KEY) || "";
  let realtimeChannel = null;
  let syncTimer = null;
  let syncing = false;
  let messages = [];

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const note = (id, message, kind) => {
    const node = $(id);
    if (!node) return;
    node.textContent = message || "";
    node.className = "integration-status" + (kind ? " " + kind : "");
  };
  const readConfig = () => {
    try { return JSON.parse(localStorage.getItem(CONFIG_KEY) || "null"); }
    catch { return null; }
  };
  const readLocalProspects = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return Array.isArray(parsed) ? parsed : (Array.isArray(parsed.prospects) ? parsed.prospects : []);
    } catch { return []; }
  };
  const cacheKey = workspaceId => "PA_PROSPECT_WORKSPACE_CACHE_" + workspaceId;
  const readWorkspaceCache = workspaceId => {
    try {
      const parsed = JSON.parse(localStorage.getItem(cacheKey(workspaceId)) || "null");
      return Array.isArray(parsed) ? parsed : null;
    } catch { return null; }
  };
  const writeWorkspaceCache = (workspaceId, records) => {
    localStorage.setItem(cacheKey(workspaceId), JSON.stringify(records));
  };
  const writeCurrentLocal = records => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1, updatedAt: new Date().toISOString(), prospects: records
    }));
    window.dispatchEvent(new CustomEvent("pa-cloud-apply-remote", { detail: { prospects: records } }));
  };
  const currentWorkspace = () => workspaces.find(w => w.id === activeWorkspaceId) || null;
  const accessToken = async () => {
    if (!client) throw new Error("Configure Supabase first.");
    const result = await client.auth.getSession();
    session = result.data.session;
    if (!session) throw new Error("Sign in to continue.");
    return session.access_token;
  };
  async function api(path, options) {
    const token = await accessToken();
    const response = await fetch(config.apiBase + "/api/v1/" + path, {
      method: (options && options.method) || "GET",
      headers: Object.assign({ "Content-Type": "application/json", "Authorization": "Bearer " + token }, (options && options.headers) || {}),
      body: options && options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Backend request failed (" + response.status + ").");
    return payload;
  }
  async function publicStatus() {
    if (!config || !config.apiBase) return;
    try {
      const response = await fetch(config.apiBase + "/api/v1/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Backend status unavailable.");
      const text = "Backend connected · Cloud " + (data.cloudSync ? "ready" : "needs Supabase keys") +
        " · Gmail " + (data.gmailOAuth ? "configured" : "waiting for Google OAuth") +
        " · Places " + (data.placesEnabled ? "enabled (daily cap " + data.placesDailyLimit + ")" : "disabled / no key");
      note("paBackendStatus", text, "success");
      if ($("paGmailConnect")) $("paGmailConnect").disabled = !data.gmailOAuth || !activeWorkspaceId;
      if ($("paPlacesSearch")) $("paPlacesSearch").disabled = !data.placesEnabled || !activeWorkspaceId;
    } catch (error) {
      note("paBackendStatus", "Backend not reachable: " + error.message, "warning");
    }
  }
  async function refreshWorkspaces() {
    await api("workspaces/accept-invites", { method: "POST", body: {} }).catch(() => null);
    const response = await api("workspaces");
    workspaces = response.workspaces || [];
    const select = $("paWorkspaceSelect");
    if (select) {
      select.innerHTML = workspaces.map(w => '<option value="' + escapeHtml(w.id) + '">' +
        escapeHtml(w.name) + " · " + escapeHtml(w.role) + "</option>").join("");
    }
    if (!workspaces.some(w => w.id === activeWorkspaceId)) {
      activeWorkspaceId = workspaces[0] ? workspaces[0].id : "";
    }
    if (select) select.value = activeWorkspaceId;
    if (activeWorkspaceId) localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeWorkspaceId);
    note("paAccountStatus", session && session.user ? "Signed in as " + (session.user.email || session.user.id) : "Not signed in", session ? "success" : "");
    if (session) note("paWorkspaceStatus", workspaces.length + " workspace(s) available. Role controls are enforced by the database.", "success");
    await refreshGmailStatus();
    await publicStatus();
  }
  async function refreshGmailStatus() {
    if (!session || !activeWorkspaceId) {
      note("paGmailStatus", "Sign in and select a workspace first.");
      return;
    }
    try {
      const status = await api("gmail/status?workspace_id=" + encodeURIComponent(activeWorkspaceId));
      note("paGmailStatus", status.connected ? "Connected: " + status.accountEmail : (status.note || "Gmail is not connected."), status.connected ? "success" : "");
      if ($("paGmailConnect")) $("paGmailConnect").hidden = !!status.connected;
      if ($("paGmailDisconnect")) $("paGmailDisconnect").hidden = !status.connected;
      if ($("paGmailRefresh")) $("paGmailRefresh").disabled = !status.connected;
      if ($("paGmailSend")) $("paGmailSend").disabled = !status.connected;
    } catch (error) {
      note("paGmailStatus", error.message, "warning");
    }
  }
  async function connectClient() {
    const saved = readConfig();
    if (!saved || !saved.supabaseUrl || !saved.supabaseAnonKey) {
      note("paConfigStatus", "Enter your Supabase Project URL and anon/public key first.", "warning");
      return;
    }
    config = saved;
    config.apiBase = String(saved.apiBase || "").replace(/\/+$/, "");
    if (!config.apiBase || !/^https?:\/\//i.test(config.apiBase)) {
      note("paConfigStatus", "Enter a valid https:// backend URL.", "warning");
      return;
    }
    try {
      const module = await import("https://esm.sh/@supabase/supabase-js@2");
      client = module.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      client.auth.onAuthStateChange(function (_event, nextSession) {
        session = nextSession;
        window.setTimeout(async function () {
          try {
            if (session) await refreshWorkspaces();
            else {
              workspaces = [];
              activeWorkspaceId = "";
              note("paAccountStatus", "Signed out.");
              note("paWorkspaceStatus", "Sign in to see your workspaces.");
            }
          } catch (error) { note("paAccountStatus", error.message, "warning"); }
        }, 0);
      });
      const result = await client.auth.getSession();
      session = result.data.session;
      note("paConfigStatus", "Supabase client ready. The anon key is public; service-role credentials stay on the backend.", "success");
      await publicStatus();
      if (session) await refreshWorkspaces();
      else note("paAccountStatus", "Supabase configured. Sign in or create an account.");
    } catch (error) {
      client = null;
      note("paConfigStatus", "Could not load the Supabase browser library: " + error.message + ". Check the internet connection and try again.", "warning");
    }
  }
  async function saveConfig() {
    const next = {
      apiBase: $("paApiBase").value.trim(),
      supabaseUrl: $("paSupabaseUrl").value.trim(),
      supabaseAnonKey: $("paSupabaseAnonKey").value.trim()
    };
    if (!/^https:\/\/.+/i.test(next.apiBase) || !/^https:\/\/.+/i.test(next.supabaseUrl) || !next.supabaseAnonKey) {
      note("paConfigStatus", "Enter valid https:// backend and Supabase URLs plus the Supabase anon/public key.", "warning");
      return;
    }
    localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
    if (client) {
      await client.auth.signOut();
      client = null;
    }
    note("paConfigStatus", "Configuration saved on this device. Connecting…");
    await connectClient();
  }
  async function signUp() {
    if (!client) throw new Error("Save the Supabase configuration first.");
    const email = $("paAuthEmail").value.trim();
    const password = $("paAuthPassword").value;
    if (!email || password.length < 8) throw new Error("Enter an email and a password of at least 8 characters.");
    const result = await client.auth.signUp({ email, password, options: { data: { workspace_name: "Powers Assets Workspace" } } });
    if (result.error) throw result.error;
    if (result.data.session) {
      session = result.data.session;
      await refreshWorkspaces();
      note("paAccountStatus", "Account created and signed in.", "success");
    } else {
      note("paAccountStatus", "Account created. Check your email to confirm it, then sign in.", "success");
    }
  }
  async function signIn() {
    if (!client) throw new Error("Save the Supabase configuration first.");
    const result = await client.auth.signInWithPassword({
      email: $("paAuthEmail").value.trim(), password: $("paAuthPassword").value
    });
    if (result.error) throw result.error;
    session = result.data.session;
    await refreshWorkspaces();
    await syncNow(false);
  }
  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    session = null;
    workspaces = [];
    activeWorkspaceId = "";
    if (realtimeChannel) await client.removeChannel(realtimeChannel);
    realtimeChannel = null;
    note("paAccountStatus", "Signed out. Local records remain on this device.");
    note("paWorkspaceStatus", "Cloud workspace is not active.");
    note("paGmailStatus", "Connect a workspace to view Gmail status.");
  }
  function localMerge(localRecords, remoteRecords) {
    const local = new Map(localRecords.map(p => [String(p.id), p]));
    const remote = new Map(remoteRecords.map(row => [String(row.prospect_id), row]));
    const merged = [];
    const toUpload = [];
    for (const [id, record] of local.entries()) {
      const row = remote.get(id);
      if (!row) { merged.push(record); toUpload.push(record); continue; }
      const localTime = Date.parse(record.updatedAt || record.createdAt || 0) || 0;
      const remoteTime = Date.parse(row.updated_at || row.record?.updatedAt || 0) || 0;
      if (localTime > remoteTime) { merged.push(record); toUpload.push(record); }
      else merged.push(row.record);
      remote.delete(id);
    }
    for (const row of remote.values()) merged.push(row.record);
    return { merged, toUpload };
  }
  async function syncNow(fromRealtime) {
    if (syncing) return;
    if (!client || !session) throw new Error("Sign in first.");
    if (!activeWorkspaceId) throw new Error("Select a workspace first.");
    const workspace = currentWorkspace();
    const key = cacheKey(activeWorkspaceId);
    let cached = readWorkspaceCache(activeWorkspaceId);
    if (!cached) {
      const unsortedLocal = readLocalProspects();
      if (unsortedLocal.length && !fromRealtime) {
        const chosen = window.confirm("This workspace has no local sync cache yet. Upload " + unsortedLocal.length +
          " prospect records into \"" + (workspace ? workspace.name : "the selected workspace") +
          "\"? Cancel keeps your current local records unchanged.");
        if (!chosen) throw new Error("Sync cancelled. No local records were uploaded.");
        cached = unsortedLocal;
      } else {
        cached = [];
      }
    }
    syncing = true;
    note("paSyncStatus", "Synchronising this workspace…");
    try {
      const { data: remote, error } = await client.from("pa_prospects")
        .select("prospect_id,record,updated_at")
        .eq("workspace_id", activeWorkspaceId);
      if (error) throw error;
      const result = localMerge(cached, remote || []);
      if (result.toUpload.length) {
        const rows = result.toUpload.map(record => ({
          workspace_id: activeWorkspaceId,
          prospect_id: String(record.id),
          record,
          created_by: session.user.id,
          updated_by: session.user.id,
          updated_at: record.updatedAt || new Date().toISOString()
        }));
        const { error: uploadError } = await client.from("pa_prospects").upsert(rows, { onConflict: "workspace_id,prospect_id" });
        if (uploadError) throw uploadError;
      }
      writeWorkspaceCache(activeWorkspaceId, result.merged);
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeWorkspaceId);
      writeCurrentLocal(result.merged);
      note("paSyncStatus", result.merged.length + " prospects synced to " + (workspace ? workspace.name : "workspace") + ". Changes sync automatically while signed in.", "success");
      subscribeRealtime(activeWorkspaceId);
    } finally {
      syncing = false;
    }
  }
  function subscribeRealtime(workspaceId) {
    if (!client || !workspaceId) return;
    if (realtimeChannel) client.removeChannel(realtimeChannel);
    realtimeChannel = client.channel("pa-workspace-" + workspaceId)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "pa_prospects", filter: "workspace_id=eq." + workspaceId
      }, function () {
        if (!syncing) window.setTimeout(() => syncNow(true).catch(error => note("paSyncStatus", error.message, "warning")), 700);
      }).subscribe();
  }
  function scheduleSync(records) {
    if (!activeWorkspaceId || !client || !session) return;
    // Do not create a workspace cache until that workspace's first sync is explicitly confirmed.
    if (!readWorkspaceCache(activeWorkspaceId)) return;
    writeWorkspaceCache(activeWorkspaceId, records);
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => syncNow(true).catch(error => note("paSyncStatus", error.message, "warning")), 1600);
  }
  async function inviteMember() {
    const result = await api("workspaces/invite", {
      method: "POST",
      body: { workspace_id: activeWorkspaceId, email: $("paInviteEmail").value.trim(), role: $("paInviteRole").value }
    });
    note("paInviteStatus", result.note || "Invitation recorded.", result.emailSent ? "success" : "");
    $("paInviteEmail").value = "";
  }
  async function connectGmail() {
    const result = await api("gmail/oauth/start", { method: "POST", body: { workspace_id: activeWorkspaceId } });
    window.location.href = result.url;
  }
  async function disconnectGmail() {
    await api("gmail/disconnect", { method: "POST", body: { workspace_id: activeWorkspaceId } });
    note("paGmailStatus", "Gmail connection disconnected.", "success");
    if ($("paGmailConnect")) $("paGmailConnect").hidden = false;
    if ($("paGmailDisconnect")) $("paGmailDisconnect").hidden = true;
  }
  function renderMessages(items) {
    messages = items || [];
    $("paGmailMessages").innerHTML = messages.map(message =>
      '<button type="button" class="integration-message" data-gmail-message="' + escapeHtml(message.id) + '">' +
      '<strong>' + escapeHtml(message.subject || "(No subject)") + '</strong>' +
      '<span>' + escapeHtml(message.from || "") + '</span>' +
      '<small>' + escapeHtml(message.snippet || "") + '</small>' +
      '<small>' + escapeHtml(message.date || "") + '</small></button>'
    ).join("") || '<p class="integration-empty">No messages found for this query.</p>';
  }
  async function refreshInbox() {
    const data = await api("gmail/messages?workspace_id=" + encodeURIComponent(activeWorkspaceId) + "&limit=10&q=" + encodeURIComponent("in:inbox"));
    renderMessages(data.messages);
    note("paGmailInboxStatus", "Loaded " + (data.messages || []).length + " inbox messages. Open one to read its body.", "success");
  }
  async function openMessage(id) {
    const data = await api("gmail/messages?workspace_id=" + encodeURIComponent(activeWorkspaceId) + "&message_id=" + encodeURIComponent(id));
    const box = $("paGmailReader");
    box.hidden = false;
    $("paGmailReaderSubject").textContent = data.subject || "(No subject)";
    $("paGmailReaderFrom").textContent = (data.from || "") + " · " + (data.date || "");
    $("paGmailReaderBody").textContent = data.bodyText || data.snippet || "(No text body available.)";
  }
  async function sendGmail() {
    const result = await api("gmail/send", {
      method: "POST",
      body: {
        workspace_id: activeWorkspaceId,
        to: $("paGmailTo").value.trim(),
        subject: $("paGmailSubject").value.trim(),
        text: $("paGmailBody").value,
        prospect_id: ""
      }
    });
    note("paGmailSendStatus", "Email sent successfully. Gmail message ID: " + result.message_id, "success");
    $("paGmailBody").value = "";
  }
  async function searchPlaces() {
    const query = $("paPlaceQuery").value.trim();
    const location = $("paPlaceLocation").value.trim();
    const limit = Number($("paPlaceLimit").value || "10");
    const data = await api("places/search", {
      method: "POST", body: { workspace_id: activeWorkspaceId, query, location, limit }
    });
    const list = data.places || [];
    $("paPlacesResults").innerHTML = list.map((place, index) =>
      '<article class="place-result"><div><strong>' + escapeHtml(place.name) + '</strong><p>' +
      escapeHtml(place.address) + '</p><small>' + escapeHtml(place.category || "Business / place") + '</small></div>' +
      '<div class="place-actions">' + (place.googleMapsUrl ? '<a href="' + escapeHtml(place.googleMapsUrl) + '" target="_blank" rel="noopener">Open Maps ↗</a>' : '') +
      '<button type="button" data-capture-place="' + index + '">Add prospect</button></div></article>'
    ).join("") || '<p class="integration-empty">No matching places returned. Try a wider category or area.</p>';
    window.PALastPlacesResults = list;
    note("paPlacesStatus", list.length + " results returned. Review each result before adding it to your prospect list.", "success");
  }
  function bind() {
    $("paSaveConfig").addEventListener("click", () => saveConfig().catch(error => note("paConfigStatus", error.message, "warning")));
    $("paSignUp").addEventListener("click", () => signUp().catch(error => note("paAccountStatus", error.message, "warning")));
    $("paSignIn").addEventListener("click", () => signIn().catch(error => note("paAccountStatus", error.message, "warning")));
    $("paSignOut").addEventListener("click", () => signOut().catch(error => note("paAccountStatus", error.message, "warning")));
    $("paSyncNow").addEventListener("click", () => syncNow(false).catch(error => note("paSyncStatus", error.message, "warning")));
    $("paWorkspaceSelect").addEventListener("change", async () => {
      const previousWorkspaceId = activeWorkspaceId;
      const nextWorkspaceId = $("paWorkspaceSelect").value;
      if (previousWorkspaceId) writeWorkspaceCache(previousWorkspaceId, readLocalProspects());
      activeWorkspaceId = nextWorkspaceId;
      try {
        await syncNow(false);
        await refreshGmailStatus();
      } catch (error) {
        activeWorkspaceId = previousWorkspaceId;
        $("paWorkspaceSelect").value = previousWorkspaceId;
        if (previousWorkspaceId) localStorage.setItem(ACTIVE_WORKSPACE_KEY, previousWorkspaceId);
        else localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
        note("paSyncStatus", error.message + " Previous workspace restored; nothing was uploaded to the new workspace.", "warning");
      }
    });
    $("paInviteBtn").addEventListener("click", () => inviteMember().catch(error => note("paInviteStatus", error.message, "warning")));
    $("paGmailConnect").addEventListener("click", () => connectGmail().catch(error => note("paGmailStatus", error.message, "warning")));
    $("paGmailDisconnect").addEventListener("click", () => disconnectGmail().catch(error => note("paGmailStatus", error.message, "warning")));
    $("paGmailRefresh").addEventListener("click", () => refreshInbox().catch(error => note("paGmailInboxStatus", error.message, "warning")));
    $("paGmailSend").addEventListener("click", () => sendGmail().catch(error => note("paGmailSendStatus", error.message, "warning")));
    $("paPlacesSearch").addEventListener("click", () => searchPlaces().catch(error => note("paPlacesStatus", error.message, "warning")));
    $("paGmailMessages").addEventListener("click", event => {
      const item = event.target.closest("[data-gmail-message]");
      if (item) openMessage(item.dataset.gmailMessage).catch(error => note("paGmailInboxStatus", error.message, "warning"));
    });
    $("paPlacesResults").addEventListener("click", event => {
      const button = event.target.closest("[data-capture-place]");
      if (!button) return;
      const place = (window.PALastPlacesResults || [])[Number(button.dataset.capturePlace)];
      if (!place) return;
      window.dispatchEvent(new CustomEvent("pa-cloud-capture-prospect", { detail: {
        id: "PA-PLACE-" + Date.now().toString(36),
        company: place.name, country: /dubai|abu dhabi|sharjah|uae|united arab emirates/i.test($("paPlaceLocation").value) ? "UAE" : "Nigeria", city: $("paPlaceLocation").value.trim(),
        sector: place.category || "Other", priority: "Medium", status: "New",
        qualification: "Potential opportunity", website: "", companyLinkedIn: "",
        signal: "Discovered through Google Places. Verify the company's real property need before outreach.",
        summary: "Discovered through Google Places. This is a business discovery result, not a confirmed property requirement.",
        placeId: place.placeId || "", contactPage: place.googleMapsUrl || "",
        sources: place.googleMapsUrl ? [place.googleMapsUrl] : [],
        contacts: [], activities: [{ date: new Date().toISOString(), type: "Places discovery", note: "Manually selected from a Places API result." }],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      } }));
      button.textContent = "Added to prospects";
      button.disabled = true;
    });
  }

  function populateConfigInputs() {
    const saved = readConfig();
    if (saved) {
      $("paApiBase").value = saved.apiBase || "";
      $("paSupabaseUrl").value = saved.supabaseUrl || "";
      $("paSupabaseAnonKey").value = saved.supabaseAnonKey || "";
    }
  }

  try {
    populateConfigInputs();
    bind();
    const query = new URLSearchParams(window.location.search);
    if (query.has("pa_gmail")) {
      note("paGmailStatus", "Google returned: " + query.get("pa_gmail") + ". Check the connection status below.", query.get("pa_gmail") === "connected" ? "success" : "warning");
    }
    config = readConfig();
    if (config) await connectClient();
    else note("paConfigStatus", "Enter your backend URL, Supabase URL and Supabase anon key to enable accounts and cloud sync.");
    window.PACloud = { scheduleSync, syncNow, getWorkspaceId: () => activeWorkspaceId };
    window.dispatchEvent(new CustomEvent("pa-cloud-ready"));
  } catch (error) {
    console.error("Prospect Desk cloud module:", error);
    note("paConfigStatus", "Cloud tools could not start: " + error.message + ". Local prospecting remains available.", "warning");
  }
})();
