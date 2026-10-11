import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function login(page:Page){
  await page.goto("/login");
  await page.getByRole("button",{name:"1-Click Demo Login"}).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("referral, partner receipt, user status and revocation",async ({page,request})=>{
  await login(page);
  const response=await request.post("http://localhost:8000/api/v1/incidents",{headers:{Authorization:"Bearer mock-user-demo"},
    data:{title:"Browser referral fixture",description:"Synthetic incident.",category:"other",occurred_at:new Date().toISOString()}});
  expect(response.status()).toBe(201);
  const id=(await response.json()).id;
  await page.goto("/incidents/"+id);
  await page.getByText("Refer to a helpline",{exact:true}).click();
  await page.getByLabel("I consent to sharing").check();
  await page.getByRole("button",{name:"Send referral"}).click();
  const reference=await page.getByText(/^SH-[A-F0-9]{12}$/).textContent();
  await page.goto("/partner");
  await page.getByRole("button",{name:"Enter as demo case worker"}).click();
  await page.getByLabel("Search reference").fill(reference!);
  await page.getByRole("button",{name:reference!}).click();
  await page.getByRole("button",{name:"Acknowledge",exact:true}).click();
  await expect(page.getByRole("heading",{name:reference+" · acknowledged"})).toBeVisible();
  await page.goto("/incidents/"+id);
  await page.getByText("Refer to a helpline",{exact:true}).click();
  await expect(page.getByRole("article").filter({hasText:reference!})).toContainText("acknowledged");
  await page.getByRole("button",{name:"Revoke sharing"}).click();
  await expect(page.getByRole("article").filter({hasText:reference!})).toContainText("revoked");
});

test("demo gate and removal of Quick Exit",async ({page,context})=>{
  await context.addCookies([{name:"shepherd_demo_session",value:"1",url:"http://localhost:3000"}]);
  await page.goto("/dashboard");await expect(page).toHaveURL(/login/);
  await login(page);
  const cookie=(await context.cookies()).find(c=>c.name==="shepherd_demo_session");
  expect(cookie?.httpOnly).toBe(true);
  await expect(page.getByRole("button", {name:"Quick exit", exact:true})).toHaveCount(0);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/dashboard/);
});

const publicRoutes = ["/", "/login", "/signup", "/verify", "/offline", "/presentation", "/contact-consent", "/relay/demo-rescue"];
const workspaceRoutes = ["/dashboard", "/incidents", "/incidents/new", "/evidence", "/threatlens", "/patterns", "/safecircle", "/sentinel", "/justicebridge", "/settings", "/partner"];

for(const path of [...publicRoutes, ...workspaceRoutes]){
  test("accessibility "+path,async ({page})=>{
    if(!publicRoutes.includes(path))await login(page);
    await page.goto(path);
    if(path==="/partner")await page.getByRole("button",{name:"Enter as demo case worker"}).click();
    if(path==="/relay/demo-rescue")await expect(page.getByText("Loading SHEPHERD Rescue Relay...")).toHaveCount(0);
    await page.locator("h1,h2").first().waitFor();
    const scan=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
    expect(scan.violations.filter(v=>["serious","critical"].includes(v.impact||"")).map(v=>({id:v.id,
      nodes:v.nodes.map(n=>({target:n.target,why:n.failureSummary})).slice(0,20)}))).toEqual([]);
  });
}

test("a recipient compares original bytes with a printed digest without signing in", async ({page}) => {
  await page.goto("/verify");
  await page.getByLabel("Evidence file").setInputFiles({name: "example.txt", mimeType: "text/plain", buffer: Buffer.from("abc")});
  await page.getByLabel("Recorded SHA-256 digest").fill("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  await page.getByRole("button", {name: "Compare file"}).click();
  await expect(page.getByRole("status")).toContainText("Match.");
  await page.getByLabel("Recorded SHA-256 digest").fill("0".repeat(64));
  await page.getByRole("button", {name: "Compare file"}).click();
  await expect(page.getByRole("status")).toContainText("Mismatch.");
});

test("owner creates and edits an incident, verifies and removes an image, then deletes the incident", async ({page}) => {
  await login(page);
  await page.goto("/incidents/new");
  await page.getByLabel("Title", {exact:true}).fill("Synthetic browser journey");
  await page.getByLabel("Description", {exact:true}).fill("A synthetic incident created during an automated rehearsal.");
  await page.getByRole("combobox", {name:"Category"}).click();
  await page.getByRole("option").last().click();
  await page.getByRole("button", {name:"Save incident"}).click();
  await expect(page).toHaveURL(/\/incidents\/[\da-f-]{36}$/);
  const incidentUrl = page.url();
  await page.getByRole("link", {name:"Edit", exact:true}).click();
  await page.getByLabel("Title", {exact:true}).fill("Updated synthetic browser journey");
  await page.getByRole("button", {name:"Save changes"}).click();
  await expect(page.getByRole("heading", {name:"Updated synthetic browser journey"})).toBeVisible();
  await page.goto("/evidence?incident="+incidentUrl.split("/").pop());
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ7sAAAAASUVORK5CYII=", "base64");
  await page.locator('input[capture="environment"]').setInputFiles({name:"rehearsal.png", mimeType:"image/png", buffer:image});
  await expect(page.getByText("Photo Evidence uploaded and compared")).toBeVisible();
  await page.getByRole("button",{name:"Verify hash"}).click();
  await expect(page.getByText("Matches recorded reference")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button",{name:"Delete evidence"}).click();
  await expect(page.getByRole("button",{name:"Verify hash"})).toHaveCount(0);
  await page.goto(incidentUrl);
  await page.getByRole("button",{name:"More actions"}).click();
  await page.getByRole("menuitem",{name:"Delete incident"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Delete incident"}).click();
  await expect(page).toHaveURL(/\/incidents$/);
});

test("device privacy preferences lock the returning tab and the owner can export records", async ({page}) => {
  await login(page);
  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", {name:"Export account records"}).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  await page.getByLabel(/Discreet title/i).check();
  await page.getByLabel("New device PIN").fill("458296");
  await page.getByRole("button",{name:"Save device preferences"}).click();
  await expect(page.getByText("Device preferences saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading",{name:"Notes",exact:true})).toBeVisible();
  await page.getByLabel("Device PIN",{exact:true}).fill("458296");
  await page.getByRole("button",{name:"Unlock",exact:true}).click();
  await expect(page.getByRole("button",{name:"Export account records"})).toBeVisible();
});

test("analysis consent, pattern retrieval and an informational PDF use the selected incident", async ({page}) => {
  await login(page);
  await page.goto("/threatlens");
  const consent = page.getByLabel("Allow Google Gemini to process incident text", {exact:false});
  await expect(consent).not.toBeChecked();
  for (const permitted of [false,true]) {
    await consent.setChecked(permitted);
    const completed = page.waitForResponse(r => r.url().endsWith("/analysis") && r.request().method() === "POST");
    await page.getByRole("button",{name:"Run analysis"}).click();
    const response = await completed;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON().allow_external_ai).toBe(permitted);
    expect((await response.json()).limitations.length).toBeGreaterThan(0);
  }
  const graph = page.waitForResponse(r => r.url().includes("/api/v1/graph/") && r.ok());
  await page.goto("/patterns");
  expect(Array.isArray((await (await graph).json()).edges)).toBe(true);
  await page.goto("/justicebridge");
  await page.getByRole("button", {name:"Generate report"}).click();
  const received = page.waitForEvent("download");
  await page.getByRole("button", {name:"Download report",exact:true}).click();
  expect((await received).suggestedFilename()).toMatch(/\.pdf$/);
});

test("a recipient accepts an invitation, the owner checks in and the recipient can opt out", async ({page}) => {
  await login(page);
  await page.goto("/safecircle");
  await page.getByRole("button",{name:"Add contact",exact:true}).first().click();
  const dialog = page.getByRole("dialog");
  const name = "Synthetic contact " + Date.now();
  await dialog.getByLabel("Name",{exact:true}).fill(name);
  await dialog.getByLabel("Email address").fill("rehearsal@example.test");
  await dialog.getByLabel("This person has agreed to be listed").check();
  await dialog.getByRole("button", {name:"Add contact"}).click();
  const invitation = await page.getByRole("link",{name:/simulated recipient invitation/}).getAttribute("href");
  await page.goto(invitation!);
  await page.getByRole("button", {name:"Accept alerts"}).click();
  await expect(page.getByText("Alerts enabled.",{exact:false})).toBeVisible();
  await page.goto("/safecircle");
  await page.getByRole("combobox",{name:"Trusted contact", exact:true}).click();
  await page.getByRole("option",{name,exact:true}).click();
  await page.getByLabel("I consent to this check-in session").check();
  const started = page.waitForResponse(r => r.url().endsWith("/safety-sessions") && r.request().method() === "POST");
  await page.getByRole("button",{name:"Start safety session"}).click();
  const session = await started;
  expect(session.ok()).toBe(true);
  const checkedIn = page.waitForResponse(r => r.url().endsWith("/checkin") && r.ok());
  await page.getByRole("button",{name:/safe — check in/}).first().click();
  expect((await (await checkedIn).json()).status).toBe("checked_in");
  await page.goto(invitation!);
  await page.getByRole("button",{name:"Stop alerts"}).click();
  await expect(page.getByText("Alerts stopped.")).toBeVisible();
});

test("synthetic journey verification, Silent Assist receipt and relay expiry", async ({page,request}) => {
  expect((await (await request.get("http://localhost:8000/ready")).json()).synthetic_demo).toBe(true);
  await login(page);
  await page.goto("/sentinel");
  const end = page.getByRole("button",{name:"End Journey Safely"});
  const simulator = page.getByRole("tab",{name:"Interactive Demo Simulator"});
  await end.or(simulator).first().waitFor();
  if (await end.isVisible()) await end.click();
  await simulator.click();
  await page.getByRole("button",{name:"Simulate Detour"}).click();
  const response = page.waitForResponse(r => r.url().includes("/verifications/") && r.url().endsWith("/respond"));
  await page.getByRole("button",{name:/Yes, I'm Safe/i}).click();
  expect((await response).ok()).toBe(true);
  await end.click();
  await simulator.click();
  const received = page.waitForResponse(r => r.url().includes("/relay/") && r.url().endsWith("/acknowledge"));
  await page.getByRole("button",{name:"Simulate Distress"}).click();
  expect((await received).ok()).toBe(true);
  await page.goto("/relay/demo-expired");
  await expect(page.getByText(/relay link has expired/i)).toBeVisible();
});

test("Settings controls the default analysis disclosure state", async ({page}) => {
  await login(page);
  await page.goto("/settings");
  const setting = page.getByRole("switch", {name:"Expand AI disclosures by default"});
  await expect(setting).toBeChecked();
  await setting.click();
  await expect(setting).not.toBeChecked();
  await page.goto("/patterns");
  const disclosure = page.locator("details").filter({hasText:"Analysis limitations"});
  await expect(disclosure).toBeVisible();
  await expect(disclosure).not.toHaveAttribute("open", "");
  await disclosure.locator("summary").click();
  await expect(disclosure).toHaveAttribute("open", "");
});

test("destination suggestions support the keyboard and save real coordinates", async ({page, request}) => {
  const headers = {Authorization:"Bearer mock-user-demo"};
  const active = await request.get("http://localhost:8000/api/v1/sentinel/sessions/active",{headers});
  const current = await active.json();
  if (current?.id) await request.post(`http://localhost:8000/api/v1/sentinel/sessions/${current.id}/stop`,{headers});
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({latitude:28.61, longitude:77.22});
  await page.route("https://photon.komoot.io/api/**", route => route.fulfill({json:{features:[
    {geometry:{coordinates:[77.2294928,28.6129332]},properties:{name:"India Gate",city:"New Delhi",country:"India"}},
  ]}}));
  await login(page);
  await page.goto("/sentinel");
  const destination = page.getByRole("combobox",{name:"Destination"});
  await destination.fill("India Gate");
  await expect(page.getByRole("option",{name:/India Gate/})).toBeVisible();
  await destination.press("ArrowDown");
  await destination.press("Enter");
  await expect(destination).toHaveValue("India Gate, New Delhi, India");
  await page.getByRole("button",{name:"Activate Sentinel Monitoring"}).click();
  const stored = await request.get("http://localhost:8000/api/v1/sentinel/sessions/active",{headers});
  await expect.poll(async () => {
    const response = await request.get(stored.url(),{headers});
    return (await response.json())?.destination_lat;
  }).toBe(28.6129332);
});

test("relay acknowledgement can be retried after a temporary failure", async ({page, request}) => {
  const alert = await request.post("http://localhost:8000/api/v1/sentinel/silent-assist",{
    headers:{Authorization:"Bearer mock-user-relay-retry"}, data:{is_demo:true},
  });
  expect(alert.ok()).toBe(true);
  const token = (await alert.json()).relay_token;
  await page.route(`**/relay/${token}/acknowledge`,route=>route.fulfill({status:503,json:{message:"Temporary failure"}}),{times:1});
  await page.goto("/relay/"+token);
  const responder = page.getByRole("textbox",{name:/name/i}).first();
  await responder.fill("Synthetic responder");
  const button = page.getByRole("button",{name:/Acknowledge & Confirm/i});
  await button.click();
  await expect(page.getByRole("alert").filter({hasText:"try again"})).toBeVisible();
  await expect(responder).toHaveValue("Synthetic responder");
  await button.click();
  await expect(page.getByText("Response Recorded")).toBeVisible();
});

test("desktop login introduction has readable text and street zoom is unobstructed", async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/login");
  const intro = page.getByRole("heading", {name:"A private record, on your terms."});
  await expect(intro).toHaveCSS("color", "rgb(255, 255, 255)");
  const tile = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ7sAAAAASUVORK5CYII=", "base64");
  await page.route("https://tile.openstreetmap.org/**", route=>route.fulfill({contentType:"image/png",body:tile}));
  await login(page);
  await expect(page.locator(".leaflet-tile-loaded").first()).toBeVisible();
  const zoom = page.getByRole("button",{name:"Zoom in"}).first();
  await expect(zoom).toBeVisible();
  await zoom.click();
});
