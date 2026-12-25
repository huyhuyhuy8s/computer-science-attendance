// Location permission in real iPhone Safari, on a simulator set to Vietnamese (.github/workflows/iphone.yml).
// Taps the phone's own screen, so Apple's windows and the Settings our help text points to are tested too.
// The simulator has no camera: a check-in counts as past the location step once the camera screen opens.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const { UDID, APP_URL = "http://localhost:3000", APPIUM = "http://127.0.0.1:4723" } = process.env;
const SHOTS = "iphone-screens";
const SAFARI = "com.apple.mobilesafari";
const SETTINGS = "com.apple.Preferences";
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let session = "";
async function call(method, path, body) {
  const response = await fetch(`${APPIUM}${session}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(method === "POST" && { body: JSON.stringify(body ?? {}) }),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(value?.message ?? response.statusText);
  return value;
}
const mobile = (name, args = {}) => call("POST", "/execute/sync", { script: `mobile: ${name}`, args: [args] });

async function until(what, look, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const found = await look();
    if (found) return found;
  }
  throw new Error(`Not on the screen: ${what}`);
}

async function find(text, types = "") {
  const elements = await call("POST", "/elements", {
    using: "-ios predicate string",
    value: `visible == 1 AND type != "XCUIElementTypeOther" ${types} AND (label == "${text}" OR label BEGINSWITH "${text},")`,
  }).catch(() => []); // no app in front for a moment
  return elements.at(-1);
}
const see = (text, seconds) => until(`“${text}”`, () => find(text), seconds);
const CONTROLS = 'AND type IN {"XCUIElementTypeButton", "XCUIElementTypeCell"}';
/** Prefers a control over plain text with the same words. Looks again if the page changed under the tap. */
const tap = async (text) => {
  await until(`“${text}” to tap`, async () => {
    const element = (await find(text, CONTROLS)) ?? (await find(text));
    if (!element) return false;
    return call("POST", `/element/${Object.values(element)[0]}/click`).then(
      () => true,
      () => false,
    );
  });
  await sleep(1500);
};

const buttons = () => mobile("alert", { action: "getButtons" }).catch(() => null);
/** Answers the window that is open now. */
async function answer(label) {
  const offered = await until("a permission window", buttons);
  if (!offered.includes(label)) throw new Error(`The window offers ${offered.join(" / ")}, not ${label}`);
  await mobile("alert", { action: "accept", buttonLabel: label });
  await sleep(2000);
}
/** Taps the check-in button until a window opens: Safari's own tips can swallow a tap. */
async function startAndBeAsked() {
  for (let i = 0; i < 4; i++) {
    await tap("Điểm danh");
    if (await until("a permission window", buttons, 10).catch(() => null)) return;
  }
  throw new Error("No permission window opened");
}
async function noWindow() {
  await sleep(3000);
  const offered = await buttons();
  if (offered) throw new Error(`A window opened: ${offered.join(" / ")}`);
}

const simctl = (...args) => execFileSync("xcrun", ["simctl", ...args]);
async function openPage() {
  simctl("openurl", UDID, APP_URL);
  await sleep(4000);
  await mobile("activateApp", { bundleId: SAFARI }); // iOS may have closed and restarted it
  await see("Điểm danh", 90); // the first page after a start is slow
}

/** Opens Settings and taps through it, scrolling down to each entry. */
async function settings(...path) {
  await mobile("terminateApp", { bundleId: SETTINGS });
  await mobile("activateApp", { bundleId: SETTINGS });
  await sleep(3000);
  for (const text of path) {
    for (let i = 0; i < 8 && !(await find(text)); i++) await mobile("swipe", { direction: "up" }).catch(() => {});
    await tap(text);
  }
}
/** The phone's own switch, by the path the help text gives. */
async function setSafariLocation(choice) {
  await settings("Quyền riêng tư & Bảo mật", "Dịch vụ định vị", "Trang web Safari", choice);
  await sleep(3000); // iOS closes Safari when this changes
  await openPage();
}

let failed = 0;
async function check(name, work) {
  let problem;
  try {
    await work();
  } catch (error) {
    failed++;
    problem = error.message.slice(0, 400);
  }
  console.log(problem ? `✗ ${name}\n  ${problem}` : `✓ ${name}`);
  const file = `${SHOTS}/${name.replaceAll(/[^a-z0-9]+/gi, "-")}`;
  writeFileSync(`${file}.png`, Buffer.from(await call("GET", "/screenshot"), "base64"));
  if (problem) writeFileSync(`${file}.xml`, await call("GET", "/source").catch(String));
}

const created = await call("POST", "/session", {
  capabilities: {
    alwaysMatch: {
      platformName: "iOS",
      "appium:automationName": "XCUITest",
      "appium:udid": UDID,
      // No app under test: iOS closes Safari when its location switch changes, and that would end the session.
      "appium:language": "vi",
      "appium:locale": "vi_VN",
      "appium:isHeadless": true,
      "appium:usePreinstalledWDA": true,
      "appium:prebuiltWDAPath": "/tmp/wda/WebDriverAgentRunner-Runner.app",
      "appium:wdaLaunchTimeout": 240_000,
      "appium:newCommandTimeout": 600,
    },
  },
});
session = `/session/${created.sessionId}`;
simctl("location", UDID, "set", "10.852,106.772"); // inside CAMPUS_BOUNDS
await openPage();
if (await until("Safari's welcome tip", () => find("Đóng"), 15).catch(() => null)) await tap("Đóng");

await check("1 refused for the site: the app says location is blocked", async () => {
  await startAndBeAsked();
  await answer("Cho phép khi dùng ứng dụng"); // the phone, about Safari
  await answer("Từ chối"); // Safari, about the site
  await see("Vị trí đang bị chặn");
});
await check("2 after our reload button Safari asks again, and allowing works", async () => {
  await tap("Tải lại trang");
  await startAndBeAsked();
  await answer("Cho phép");
  await see("Huỷ");
});
await check("3 switched off in Settings: no window, the app says location is blocked", async () => {
  await setSafariLocation("Không");
  await tap("Điểm danh");
  await noWindow();
  await see("Vị trí đang bị chặn");
});
await check("4 following the help text fixes it", async () => {
  await setSafariLocation("Khi dùng Ứng dụng");
  await tap("Điểm danh");
  if (await buttons()) await answer("Cho phép");
  await see("Huỷ");
});

await check("5 Safari has its own location and camera setting where the help text says", async () => {
  for (const name of ["Vị trí", "Camera"]) {
    await settings("Ứng dụng", "Safari", name);
    await see("Hỏi");
    await see("Từ chối");
    await see("Cho phép");
  }
});

await call("DELETE", "");
console.log(failed ? `${failed} failed` : "All passed");
process.exitCode = failed ? 1 : 0;
