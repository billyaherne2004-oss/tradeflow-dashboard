/* Tradeflow cloud account + workspace sync adapter.
   Requires the Supabase JS v2 UMD bundle and the SQL migration in /supabase.
   The app continues to work locally when cloud credentials are not configured. */
(function () {
  "use strict";

  const CONFIG_KEY = "tradeflowSupabaseConfig";
  const BUSINESS_KEY = "tradeflowActiveBusinessId";
  const PHOTO_BUCKET = "tradeflow-job-photos";

  // This is a public browser key, designed to be used in client-side apps.
  // Never replace it with a Supabase secret or service_role key.
  const DEFAULT_SUPABASE_CONFIG = Object.freeze({
    url: "https://hvozrdejbiautknkledl.supabase.co",
    key: "sb_publishable_EVZ-QEoGWy-5oXPAMrn4VA_8eknniIG"
  });
  let client = null;
  let session = null;
  let activeBusiness = null;
  let availableBusinesses = [];
  let workspaceVersion = null;
  let saveTimer = null;
  let saving = false;
  let activeSavePromise = null;
  let queuedSnapshot = null;
  let applyingRemote = false;
  let initialized = false;
  let conflict = false;
  let retryNeeded = false;

  const $ = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));

  function configFromStorage() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG_KEY) || "null") || DEFAULT_SUPABASE_CONFIG;
    } catch (_) {
      return DEFAULT_SUPABASE_CONFIG;
    }
  }

  function updateCloudMigrationNotice() {
    const notice = $("cloudMigrationNotice");
    if (notice) {
      if (client && session && activeBusiness) {
        notice.hidden = true;
      } else {
        notice.hidden = false;
        if (client && session) {
          notice.textContent = "Your Supabase account is connected. Create or select a business workspace to start syncing its records.";
        } else if (client) {
          notice.textContent = "Your Supabase project is configured. Sign in or create your Tradeflow account to open a cloud workspace.";
        } else {
          notice.textContent = "Cloud sync is optional. Connect a Supabase project with the Tradeflow database migration applied, then sign in and open a business workspace to sync your records.";
        }
      }
    }

    const warning = $("prototypeDataNotice");
    if (warning) {
      if (client && session && activeBusiness) {
        warning.textContent = "Cloud workspace active: records are stored in your Supabase workspace and synchronised automatically. Keep using test data until separate-business access tests and the production security review are complete.";
      } else {
        warning.textContent = "Local preview records are stored only in this browser and are not synchronised to a cloud account. Do not use local preview as a live system of record or enter sensitive customer, payment or personal information.";
      }
    }
  }

  function setStatus(message, kind) {
    [ $("cloudStatus"), $("settingsCloudStatus") ].filter(Boolean).forEach((node) => {
      node.textContent = message;
      node.dataset.state = kind || "info";
    });
    const mode = $("runtimeMode");
    if (mode) {
      mode.textContent = activeBusiness && session ? "Cloud workspace" : "Local preview";
      mode.title = activeBusiness && session
        ? "Signed in and connected to a cloud business workspace"
        : "This browser is currently using local preview data";
    }
    updateCloudMigrationNotice();
  }

  function showPanel(id, visible) {
    const node = $(id);
    if (node) node.hidden = !visible;
  }

  function describeError(error) {
    if (!error) return "Unknown error";
    return error.message || error.error_description || String(error);
  }

  function setClientStatus() {
    showPanel("cloudAuthPanel", !!client && !session);
    showPanel("cloudSignedInPanel", !!client && !!session);
    showPanel("cloudContinueButton", !!client && !!session && !!activeBusiness);
    if ($("cloudAccountEmail")) {
      $("cloudAccountEmail").textContent = session && session.user
        ? session.user.email || "Signed-in account"
        : "";
    }
    const welcomeHeading = $("welcomeAuthHeading");
    const welcomeIntro = $("welcomeAuthIntro");
    const welcomeEyebrow = $("welcomeAuthEyebrow");
    if (welcomeHeading) welcomeHeading.textContent = session ? "Account & workspace" : "Welcome to Tradeflow";
    if (welcomeIntro) welcomeIntro.textContent = session
      ? "Manage your account, switch business workspaces or sign out."
      : "Log in to continue to your workspace, or create an account to get started.";
    if (welcomeEyebrow) welcomeEyebrow.textContent = session ? "YOUR TRADEFLOW ACCOUNT" : "YOUR BUSINESS, IN ONE PLACE";
  }

  function populateBusinesses(businesses) {
    availableBusinesses = businesses || [];
    const select = $("cloudBusinessSelect");
    if (!select) return;
    select.innerHTML = "";
    (businesses || []).forEach((business) => {
      const option = document.createElement("option");
      option.value = business.id;
      option.textContent = business.name;
      select.appendChild(option);
    });
    if (activeBusiness) select.value = activeBusiness.id;
  }

  function getApp() {
    if (!window.TradeflowApp) throw new Error("Tradeflow app bridge is not ready. Refresh the page and try again.");
    return window.TradeflowApp;
  }

  async function createClient(url, key) {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("The Supabase library could not load. Check your internet connection and refresh Tradeflow.");
    }
    client = window.supabase.createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    client.auth.onAuthStateChange((event, nextSession) => {
      session = nextSession || null;
      setClientStatus();
      if (event === "PASSWORD_RECOVERY") {
        showPanel("cloudResetPasswordPanel", true);
        showPanel("cloudWorkspaceControls", false);
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        setStatus("Choose a new password for your Tradeflow account.", "success");
        return;
      }
      if (session) {
        window.setTimeout(() => loadBusinesses(), 0);
      } else {
        activeBusiness = null;
        workspaceVersion = null;
        conflict = false;
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        setStatus("Connected to Supabase. Sign in to open a business workspace.", "info");
        showPanel("cloudWorkspaceControls", false);
      }
    });
  }

  async function connectCloud() {
    const url = ($("cloudProjectUrl")?.value || "").trim().replace(/\/$/, "");
    const key = ($("cloudPublishableKey")?.value || "").trim();
    if (!/^https:\/\/[a-z0-9.-]+\.supabase\.co$/i.test(url)) {
      setStatus("Enter the Supabase Project URL, for example https://your-project.supabase.co.", "error");
      return;
    }
    if (!key) {
      setStatus("Paste your Supabase publishable key. Never use a secret or service_role key here.", "error");
      return;
    }
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ url, key }));
      setStatus("Connecting to Supabase…", "info");
      await createClient(url, key);
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      session = result.data.session || null;
      setClientStatus();
      if (session) await loadBusinesses();
      else {
        showPanel("cloudAuthPanel", true);
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        setStatus("Project connected. Log in or create your Tradeflow account to continue.", "success");
      }
    } catch (error) {
      setStatus("Could not connect: " + describeError(error), "error");
    }
  }

  async function initialise() {
    if (initialized) return;
    initialized = true;
    const config = configFromStorage();
    if ($("cloudProjectUrl") && config) $("cloudProjectUrl").value = config.url || "";
    if ($("cloudPublishableKey") && config) $("cloudPublishableKey").value = config.key || "";
    if (!config || !config.url || !config.key) {
      showPanel("cloudAuthPanel", true);
      if (window.TradeflowUI) window.TradeflowUI.showWelcome();
      setStatus("Tradeflow needs a cloud connection before you can sign in. Check the connection settings and try again.", "error");
      return;
    }
    try {
      await createClient(config.url, config.key);
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      session = result.data.session || null;
      setClientStatus();
      if (session) await loadBusinesses();
      else {
        showPanel("cloudAuthPanel", true);
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        setStatus("Your Tradeflow account is ready. Log in or create an account to continue.", "info");
      }
    } catch (error) {
      showPanel("cloudAuthPanel", true);
      if (window.TradeflowUI) window.TradeflowUI.showWelcome();
      setStatus("Cloud connection unavailable: " + describeError(error), "error");
    }
  }

  async function signUp() {
    if (!client) return setStatus("Connect your Supabase project first.", "error");
    const email = ($("cloudEmail")?.value || "").trim();
    const password = $("cloudPassword")?.value || "";
    if (!email || password.length < 8) {
      setStatus("Enter a valid email address and a password of at least 8 characters.", "error");
      return;
    }
    try {
      setStatus("Creating your account…", "info");
      const redirectTo = window.location.origin + window.location.pathname;
      const result = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo }
      });
      if (result.error) throw result.error;
      if (result.data.session) {
        session = result.data.session;
        setClientStatus();
        await loadBusinesses();
      } else {
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        setStatus("Account created. Check your email to confirm the address, then log in here.", "success");
      }
    } catch (error) {
      setStatus("Sign-up failed: " + describeError(error), "error");
    }
  }

  async function signIn() {
    if (!client) return setStatus("Connect your Supabase project first.", "error");
    const email = ($("cloudEmail")?.value || "").trim();
    const password = $("cloudPassword")?.value || "";
    if (!email || !password) return setStatus("Enter your email and password.", "error");
    try {
      setStatus("Signing in…", "info");
      const result = await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      session = result.data.session;
      setClientStatus();
      await loadBusinesses();
    } catch (error) {
      setStatus("Sign-in failed: " + describeError(error), "error");
    }
  }


  async function requestPasswordReset() {
    if (!client) return setStatus("Connect your Supabase project first.", "error");
    const email = ($("cloudEmail")?.value || "").trim();
    if (!email) return setStatus("Enter your account email address first.", "error");
    try {
      setStatus("Sending a password recovery email…", "info");
      const result = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (result.error) throw result.error;
      setStatus("If an account exists for that email, Supabase will send a password recovery link. Check your inbox.", "success");
    } catch (error) {
      setStatus("Password recovery could not be started: " + describeError(error), "error");
    }
  }

  async function updateRecoveredPassword() {
    if (!client || !session) return setStatus("Open the password recovery link from your email first.", "error");
    const password = $("cloudNewPassword")?.value || "";
    const confirmation = $("cloudConfirmPassword")?.value || "";
    if (password.length < 8) return setStatus("Choose a password of at least 8 characters.", "error");
    if (password !== confirmation) return setStatus("The new passwords do not match.", "error");
    try {
      setStatus("Updating your password…", "info");
      const result = await client.auth.updateUser({ password });
      if (result.error) throw result.error;
      $("cloudNewPassword").value = "";
      $("cloudConfirmPassword").value = "";
      showPanel("cloudResetPasswordPanel", false);
      setStatus("Password updated. Your Tradeflow account is ready to use.", "success");
      await loadBusinesses();
    } catch (error) {
      setStatus("Password could not be updated: " + describeError(error), "error");
    }
  }

  async function signOut() {
if(!client)return;
try{
clearTimeout(saveTimer);
if(activeSavePromise)await activeSavePromise;
if(queuedSnapshot&&!conflict&&!retryNeeded)await flushSave();
if(queuedSnapshot||conflict)throw new Error("Some changes are still unsynced. Retry the cloud sync or resolve the version conflict before signing out.");
const result=await client.auth.signOut();
if(result.error)throw result.error;
session=null;activeBusiness=null;workspaceVersion=null;conflict=false;
setClientStatus();showPanel("cloudWorkspaceControls",false);
if(window.TradeflowUI)window.TradeflowUI.showWelcome();
setStatus("Signed out. Log in again to access your Tradeflow workspace.","success");
}catch(error){setStatus("Could not sign out safely: "+describeError(error),"error")}
}

  async function loadBusinesses() {
    if (!client || !session) return;
    setStatus("Loading your business workspaces…", "info");
    try {
      const result = await client
        .from("businesses")
        .select("id,name,business_type,currency,vat_registered,created_at")
        .order("created_at", { ascending: true });
      if (result.error) throw result.error;
      const businesses = result.data || [];
      populateBusinesses(businesses);
      showPanel("cloudWorkspaceControls", true);
      if (!businesses.length) {
        activeBusiness = null;
        workspaceVersion = null;
        if (window.TradeflowUI) window.TradeflowUI.showWelcome();
        showPanel("cloudBusinessCreate", true);
        setStatus("Your account is ready. Create your first business workspace to continue.", "success");
        return;
      }
      showPanel("cloudBusinessCreate", true);
      let wanted = null;
      try { wanted = localStorage.getItem(BUSINESS_KEY); } catch (_) {}
      const chosen = businesses.find((item) => item.id === wanted) || businesses[0];
      await selectBusiness(chosen.id);
    } catch (error) {
      if (window.TradeflowUI) window.TradeflowUI.showWelcome();
      setStatus("Could not load business workspaces: " + describeError(error), "error");
    }
  }

  async function selectBusiness(businessId, seedData) {
    if (!client || !session || !businessId) return;
    const business = await client
      .from("businesses")
      .select("id,name,business_type,currency,vat_registered")
      .eq("id", businessId)
      .single();
    if (business.error) {
      if (window.TradeflowUI) window.TradeflowUI.showWelcome();
      setStatus("Could not open that business: " + describeError(business.error), "error");
      return;
    }
    const snapshot = await client
      .from("workspace_snapshots")
      .select("data,version,updated_at")
      .eq("business_id", businessId)
      .single();
    if (snapshot.error) {
      if (window.TradeflowUI) window.TradeflowUI.showWelcome();
      setStatus("Could not load workspace data: " + describeError(snapshot.error), "error");
      return;
    }

    activeBusiness = business.data;
    workspaceVersion = Number(snapshot.data.version);
    const backupKey = "tradeflowLocalBeforeCloud:" + businessId;
    try {
      if (!localStorage.getItem(backupKey)) {
        localStorage.setItem(backupKey, JSON.stringify({
          savedAt: new Date().toISOString(),
          data: getApp().getWorkspace()
        }));
      }
    } catch (_) {}
    conflict = false;
    try { localStorage.setItem(BUSINESS_KEY, activeBusiness.id); } catch (_) {}
    populateBusinesses(availableBusinesses);
    if ($("cloudBusinessSelect")) $("cloudBusinessSelect").value = activeBusiness.id;
    getApp().setBusinessSettings(activeBusiness);
    if (seedData) {
      const saved = await client.rpc("save_workspace", {
        p_business_id: activeBusiness.id,
        p_data: seedData,
        p_expected_version: workspaceVersion
      });
      if (saved.error) {
        setStatus("Business created, but the local records could not be imported: " + describeError(saved.error) + ". Reload the workspace before trying again.", "error");
        return;
      }
      const row = Array.isArray(saved.data) ? saved.data[0] : saved.data;
      workspaceVersion = Number(row?.version || workspaceVersion + 1);
      applyingRemote = true;
      getApp().applyWorkspace(seedData);
      applyingRemote = false;
    } else {
      applyingRemote = true;
      getApp().applyWorkspace(snapshot.data.data);
      applyingRemote = false;
    }
    setStatus("Cloud workspace ready · version " + workspaceVersion + " · changes sync automatically.", "success");
    showPanel("cloudWorkspaceControls", true);
    showPanel("cloudContinueButton", true);
    if (window.TradeflowUI) window.TradeflowUI.showApp();
  }

  async function createWorkspace() {
    if (!client || !session) return setStatus("Sign in before creating a workspace.", "error");
    const name = ($("cloudBusinessName")?.value || "").trim();
    const type = $("cloudBusinessType")?.value || "Other service business";
    const currency = $("cloudBusinessCurrency")?.value || "GBP";
    const vat = $("cloudBusinessVat")?.value === "Yes";
    if (!name) return setStatus("Enter a business name.", "error");

    const importLocal = !!$("cloudImportLocalData")?.checked;
    let localData = null;
    if (importLocal) {
      try { localData = getApp().getWorkspace(); }
      catch (error) { return setStatus(describeError(error), "error"); }
    }
    const message = importLocal
      ? "Create this cloud workspace and import the records currently in this browser? Only proceed when those records belong to this business and are safe to upload. A local backup is recommended first."
      : "Create this cloud workspace with an empty set of records? Existing browser records will stay local and will not be uploaded.";
    if (!window.confirm(message)) return;

    try {
      setStatus("Creating your business workspace…", "info");
      const result = await client.rpc("create_business_with_owner", {
        p_name: name,
        p_business_type: type,
        p_currency: currency,
        p_vat_registered: vat
      });
      if (result.error) throw result.error;
      const businessId = result.data;
      if (!businessId) throw new Error("Supabase did not return a business ID.");
      await loadBusinessListWithoutAutoOpen();
      await selectBusiness(businessId, localData);
    } catch (error) {
      setStatus("Could not create the workspace: " + describeError(error), "error");
    }
  }

  async function loadBusinessListWithoutAutoOpen() {
    const result = await client
      .from("businesses")
      .select("id,name,business_type,currency,vat_registered,created_at")
      .order("created_at", { ascending: true });
    if (result.error) throw result.error;
    availableBusinesses = result.data || [];
    const select = $("cloudBusinessSelect");
    if (select) {
      select.innerHTML = "";
      availableBusinesses.forEach((business) => {
        const option = document.createElement("option");
        option.value = business.id;
        option.textContent = business.name;
        select.appendChild(option);
      });
    }
  }

  async function changeBusiness() {
const id=$("cloudBusinessSelect")?.value;
if(!id||(activeBusiness&&id===activeBusiness.id))return;
clearTimeout(saveTimer);
if(activeSavePromise)await activeSavePromise;
if(queuedSnapshot&&!conflict&&!retryNeeded)await flushSave();
if(queuedSnapshot||conflict){
setStatus("Business switch paused because cloud changes are not fully synced. Retry the sync or resolve the version conflict first.","error");
return;
}
await selectBusiness(id);
}

  function queueSave(data) {
    if (applyingRemote || !client || !session || !activeBusiness || conflict) return;
    queuedSnapshot = clone(data);
    retryNeeded = false;
    setStatus("Changes saved locally · cloud sync pending…", "info");
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(flushSave, 1000);
  }
  function retryCloudSync() {
    if (conflict) {
      setStatus("Resolve the workspace version conflict by downloading a local backup and reloading the latest cloud version.", "error");
      return Promise.resolve();
    }
    if (!queuedSnapshot) {
      setStatus("There are no pending cloud changes.", "info");
      return Promise.resolve();
    }
    retryNeeded = false;
    clearTimeout(saveTimer);
    return flushSave();
  }


  async function performWorkspaceSave() {
const payload=queuedSnapshot;
queuedSnapshot=null;
const businessId=activeBusiness.id;
const expectedVersion=workspaceVersion;
setStatus("Syncing your latest changes…","info");
try{
const result=await client.rpc("save_workspace",{
p_business_id:businessId,
p_data:payload,
p_expected_version:expectedVersion
});
if(result.error){
const code=result.error.code||"";
if(code==="40001"||/WORKSPACE_VERSION_CONFLICT/i.test(describeError(result.error))){
conflict=true;queuedSnapshot=null;retryNeeded=false;
setStatus("Sync paused: another session changed this workspace. Download a local backup, then reload the latest cloud version to continue.","error");
showPanel("cloudConflictActions",true);
}else{
queuedSnapshot=payload;retryNeeded=true;
setStatus("Cloud sync failed; your browser copy is still saved. "+describeError(result.error),"error");
}
}else{
const row=Array.isArray(result.data)?result.data[0]:result.data;
if(activeBusiness&&activeBusiness.id===businessId)workspaceVersion=Number(row?.version||expectedVersion+1);
setStatus("All changes synced · version "+(activeBusiness&&activeBusiness.id===businessId?workspaceVersion:expectedVersion+1)+".","success");
}
}catch(error){
queuedSnapshot=payload;retryNeeded=true;
setStatus("Cloud sync failed; your browser copy is still saved. "+describeError(error),"error");
}finally{
saving=false;activeSavePromise=null;
if(queuedSnapshot&&!conflict&&!retryNeeded&&client&&session&&activeBusiness)saveTimer=window.setTimeout(flushSave,500);
}
}
function flushSave() {
if(saving)return activeSavePromise||Promise.resolve();
if(!queuedSnapshot||!client||!session||!activeBusiness||conflict||retryNeeded)return Promise.resolve();
saving=true;clearTimeout(saveTimer);
activeSavePromise=performWorkspaceSave();
return activeSavePromise;
}

  async function reloadCloudWorkspace() {
if(!activeBusiness)return;
const confirm=window.confirm("Reload the latest cloud workspace? Any unsynced changes in this browser will be replaced. Download a local backup first if you need to keep them.");
if(!confirm)return;
if(activeSavePromise)await activeSavePromise;
queuedSnapshot=null;clearTimeout(saveTimer);
await selectBusiness(activeBusiness.id);
showPanel("cloudConflictActions",false);
}

  async function saveBusinessSettings(settings) {
    if (!client || !session || !activeBusiness) return;
    const result = await client
      .from("businesses")
      .update({
        name: settings.name,
        business_type: settings.type,
        currency: settings.currency,
        vat_registered: settings.vat === "Yes",
        updated_at: new Date().toISOString()
      })
      .eq("id", activeBusiness.id);
    if (result.error) {
      setStatus("Workspace data synced, but business settings were not updated: " + describeError(result.error), "error");
      return;
    }
    activeBusiness = { ...activeBusiness, name: settings.name, business_type: settings.type, currency: settings.currency, vat_registered: settings.vat === "Yes" };
    setStatus("Business profile updated.", "success");
  }

  function getPhotoPath(jobId, photoId, extension) {
    if (!activeBusiness) throw new Error("Select a cloud business before uploading job photos.");
    return activeBusiness.id + "/" + String(jobId) + "/" + String(photoId) + "." + (extension || "jpg");
  }

  async function uploadJobPhoto(jobId, photoId, file) {
    if (!client || !session || !activeBusiness) throw new Error("Sign in to a cloud workspace to upload job photos.");
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = getPhotoPath(jobId, photoId, ext);
    const result = await client.storage.from(PHOTO_BUCKET).upload(path, file, {
      upsert: true,
      contentType: file.type || "image/jpeg"
    });
    if (result.error) throw result.error;
    return path;
  }

  async function downloadJobPhoto(path) {
    if (!client || !session || !activeBusiness) throw new Error("Sign in to the active cloud workspace to back up job photos.");
    const prefix = activeBusiness.id + "/";
    if (typeof path !== "string" || !path.startsWith(prefix)) {
      throw new Error("That photo does not belong to the active business workspace.");
    }
    const result = await client.storage.from(PHOTO_BUCKET).download(path);
    if (result.error) throw result.error;
    return result.data;
  }

  async function getJobPhotoUrl(path, expiresIn) {
    if (!client || !session) throw new Error("Sign in to view cloud job photos.");
    const result = await client.storage.from(PHOTO_BUCKET).createSignedUrl(path, expiresIn || 300);
    if (result.error) throw result.error;
    return result.data.signedUrl;
  }

  async function runPhotoStorageSelfTest() {
    if (!client || !session || !activeBusiness) {
      throw new Error("Sign in and open a cloud business workspace before testing photo storage.");
    }

    const testJobId = "_tradeflow-photo-storage-check";
    const testPhotoId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : "test-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not create a test image.");
    context.fillStyle = "#3269df";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#ffffff";
    context.fillRect(12, 12, 32, 40);
    context.fillStyle = "#16875e";
    context.fillRect(52, 12, 32, 40);

    const testBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The browser could not encode the test image."));
      }, "image/png");
    });
    if (!testBlob || testBlob.type !== "image/png" || testBlob.size === 0) {
      throw new Error("The browser did not create a valid PNG test image.");
    }

    let storagePath = "";
    let primaryError = null;
    let cleanupError = null;
    let signedUrlStatus = null;
    let downloadedBytes = 0;
    try {
      storagePath = await uploadJobPhoto(testJobId, testPhotoId, testBlob);
      const signed = await getJobPhotoUrl(storagePath, 120);
      const response = await fetch(signed, { cache: "no-store" });
      signedUrlStatus = response.status;
      if (!response.ok) {
        throw new Error("The private signed image URL returned HTTP " + response.status + ".");
      }
      const servedBlob = await response.blob();
      if (!servedBlob.type.startsWith("image/")) {
        throw new Error("The signed URL did not return an image content type.");
      }

      const downloadedBlob = await downloadJobPhoto(storagePath);
      const [expectedBytes, servedBytes, downloadedArrayBuffer] = await Promise.all([
        testBlob.arrayBuffer(),
        servedBlob.arrayBuffer(),
        downloadedBlob.arrayBuffer()
      ]);
      const downloaded = new Uint8Array(downloadedArrayBuffer);
      const expected = new Uint8Array(expectedBytes);
      const served = new Uint8Array(servedBytes);
      downloadedBytes = downloaded.byteLength;
      const matches = (candidate) =>
        candidate.length === expected.length && candidate.every((byte, index) => byte === expected[index]);
      if (!matches(served)) {
        throw new Error("The image returned by the signed URL did not match the uploaded file.");
      }
      if (!matches(downloaded)) {
        throw new Error("The private Storage download did not match the uploaded file.");
      }
    } catch (error) {
      primaryError = error;
    } finally {
      if (storagePath) {
        try {
          await deleteJobPhoto(storagePath);
        } catch (error) {
          cleanupError = error;
        }
      }
    }

    if (primaryError && cleanupError) {
      throw new Error(describeError(primaryError) + " The temporary test object could not be deleted automatically; ask an administrator to remove the Tradeflow photo self-test object.");
    }
    if (primaryError) throw primaryError;
    if (cleanupError) {
      throw new Error("Photo upload, signed URL and download passed, but automatic cleanup failed: " + describeError(cleanupError));
    }

    return {
      mimeType: "image/png",
      bytes: downloadedBytes,
      signedUrlStatus,
      uploaded: true,
      signedUrlRead: true,
      privateDownload: true,
      byteIntegrity: true,
      cleanup: true
    };
  }

  async function deleteJobPhoto(path) {
    if (!client || !session) throw new Error("Sign in to delete cloud job photos.");
    const result = await client.storage.from(PHOTO_BUCKET).remove([path]);
    if (result.error) throw result.error;
  }

  window.TradeflowCloud = {
    initialise,
    connectCloud,
    signUp,
    signIn,
    requestPasswordReset,
    updateRecoveredPassword,
    signOut,
    createWorkspace,
    changeBusiness,
    queueSave,
    flushSave,
    retryCloudSync,
    reloadCloudWorkspace,
    saveBusinessSettings,
    uploadJobPhoto,
    getJobPhotoUrl,
    downloadJobPhoto,
    deleteJobPhoto,
    runPhotoStorageSelfTest,
    isConnected: () => !!client && !!session && !!activeBusiness,
    isApplyingRemote: () => applyingRemote
  };
})();