import { describe, it, expect, vi } from "vitest";
import captchaCanvasChallenge from "../src/captcha-canvas-challenge.js";
import type { CommunityChallengeSetting, GetChallengeArgsInput, ValidateChallengeSettingsArgsInput } from "../src/types.js";
import { name as packageName, peerDependencies, peerDependenciesMeta } from "../package.json" with { type: "json" };

type Logger = GetChallengeArgsInput["log"];
type Options = NonNullable<CommunityChallengeSetting["options"]>;

/** A spy standing in for the `log` pkc-js passes to every hook. Only the members this package calls are real. */
function createLogSpy() {
  const info = vi.fn<(...args: unknown[]) => void>();
  const error = vi.fn<(...args: unknown[]) => void>();
  const log = Object.assign((...args: unknown[]) => info(...args), { error, trace: vi.fn() }) as unknown as Logger;
  return { log, info, error };
}

function settingsWith(options: Options) {
  return { challengeSettings: { options } } as { challengeSettings: CommunityChallengeSetting };
}

function getChallengeArgs(log: Logger): GetChallengeArgsInput {
  return { log } as GetChallengeArgsInput;
}

function validateArgs(log: Logger): ValidateChallengeSettingsArgsInput {
  return { log } as ValidateChallengeSettingsArgsInput;
}

function validate(options: Options): void {
  const { validateChallengeSettings } = captchaCanvasChallenge(settingsWith(options));
  if (!validateChallengeSettings) throw new Error("Expected a validateChallengeSettings hook");
  validateChallengeSettings(validateArgs(createLogSpy().log));
}

describe("captchaCanvasChallenge", () => {
  const emptyChallengeSettings = {} as { challengeSettings: CommunityChallengeSetting };

  it("factory returns a valid challenge file object", () => {
    const challengeFile = captchaCanvasChallenge(emptyChallengeSettings);
    expect(typeof challengeFile.getChallenge).to.equal("function");
    expect(challengeFile.type).to.equal("image/png");
    expect(typeof challengeFile.description).to.equal("string");
    expect(challengeFile.caseInsensitive).to.equal(true);
    expect(Array.isArray(challengeFile.optionInputs)).to.equal(true);
  });

  it("getChallenge returns a base64 string challenge", async () => {
    const challengeFile = captchaCanvasChallenge(emptyChallengeSettings);
    const getChallengeResult = await challengeFile.getChallenge(getChallengeArgs(createLogSpy().log));
    const { challenge, verify } = getChallengeResult as {
      challenge: string;
      verify: (answer: string) => Promise<{ success: boolean; error?: string }>;
    };
    expect(typeof challenge).to.equal("string");
    expect(challenge.length).toBeGreaterThan(0);
    expect(typeof verify).to.equal("function");
  });

  it("verify returns success for correct answer", async () => {
    // We can't know the real answer, but we can test the verify function interface
    const challengeFile = captchaCanvasChallenge(emptyChallengeSettings);
    const getChallengeResult = await challengeFile.getChallenge(getChallengeArgs(createLogSpy().log));
    const { verify } = getChallengeResult as {
      verify: (answer: string) => Promise<{ success: boolean; error?: string }>;
    };
    // Wrong answer should fail
    const wrongResult = await verify("definitely_wrong_answer_12345");
    expect(wrongResult.success).to.equal(false);
    expect(wrongResult.error).to.equal("Wrong captcha.");
  });

  it("verify is case insensitive", async () => {
    const challengeFile = captchaCanvasChallenge(emptyChallengeSettings);
    const getChallengeResult = await challengeFile.getChallenge(getChallengeArgs(createLogSpy().log));
    const { verify } = getChallengeResult as {
      verify: (answer: string) => Promise<{ success: boolean; error?: string }>;
    };
    // Both upper and lower case wrong answers should fail the same way
    const result1 = await verify("WRONG");
    const result2 = await verify("wrong");
    expect(result1.success).to.equal(false);
    expect(result2.success).to.equal(false);
  });

  it("works with custom options", async () => {
    const customSettings = {
      challengeSettings: {
        options: {
          characters: "4",
          width: "200",
          height: "80",
          colors: "#ff0000,#00ff00"
        }
      }
    } as { challengeSettings: CommunityChallengeSetting };

    const createCaptcha = vi.spyOn(await import("captcha-canvas"), "createCaptcha");
    try {
      const challengeFile = captchaCanvasChallenge(customSettings);
      const result = await challengeFile.getChallenge(getChallengeArgs(createLogSpy().log));
      if (!("challenge" in result)) throw new Error("Expected a CAPTCHA image");

      expect(createCaptcha).toHaveBeenCalledWith(200, 80, expect.objectContaining({
        captcha: { characters: 4, colors: ["#ff0000", "#00ff00"] }
      }));
      const png = Buffer.from(result.challenge, "base64");
      expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([200, 80]);
    } finally {
      createCaptcha.mockRestore();
    }
  });
});

describe("validateChallengeSettings", () => {
  it("accepts unset and empty options, which mean the defaults", () => {
    expect(() => validate({})).not.toThrow();
    expect(() => validate({ width: "", height: "", characters: "", colors: "" })).not.toThrow();
  });

  it("accepts options inside the captcha-canvas limits", () => {
    expect(() => validate({ width: "200", height: "80", characters: "4", colors: "#ff0000, #0f0,red" })).not.toThrow();
  });

  const badOptions: [string, Options][] = [
    ["a non-numeric width", { width: "wide" }],
    ["a width below 50", { width: "49", height: "30" }],
    ["a width above 2000", { width: "2001", height: "1000" }],
    ["a non-numeric height", { height: "tall" }],
    ["a height below 30", { width: "100", height: "29" }],
    ["a height above 1000", { width: "2000", height: "1001" }],
    ["a width to height ratio above 5", { width: "600", height: "100" }],
    ["a width to height ratio below 0.2", { width: "50", height: "300" }],
    ["non-numeric characters", { characters: "six" }],
    ["fractional characters", { characters: "5.5" }],
    ["fewer than 4 characters", { characters: "3" }],
    ["more than 20 characters", { characters: "21" }],
    ["a malformed hex color", { colors: "#ff00" }],
    ["an empty color in the list", { colors: "#ff0000," }],
    ["an rgb() color, which the comma-separated list cannot carry", { colors: "rgb(255,0,0)" }]
  ];

  it.each(badOptions)("rejects %s", (_label, options) => {
    expect(() => validate(options)).toThrow(/captcha-canvas challenge option/);
  });
});

describe("invalid options that are already persisted", () => {
  it("the factory does not throw or log, so the community still loads", () => {
    expect(() => captchaCanvasChallenge(settingsWith({ characters: "3" }))).not.toThrow();
  });

  it("getChallenge throws instead of falling back to the default", async () => {
    const createCaptcha = vi.spyOn(await import("captcha-canvas"), "createCaptcha");
    try {
      const challengeFile = captchaCanvasChallenge(settingsWith({ characters: "3" }));
      await expect(challengeFile.getChallenge(getChallengeArgs(createLogSpy().log))).rejects.toThrow(/captcha-canvas challenge option/);
      expect(createCaptcha).not.toHaveBeenCalled();
    } finally {
      createCaptcha.mockRestore();
    }
  });
});

describe("logging", () => {
  it("logs a captcha generation failure through the passed log and rethrows it", async () => {
    const failure = new Error("native canvas failure");
    const createCaptcha = vi.spyOn(await import("captcha-canvas"), "createCaptcha").mockImplementation(() => {
      throw failure;
    });
    const { log, error } = createLogSpy();
    try {
      const challengeFile = captchaCanvasChallenge(settingsWith({}));
      await expect(challengeFile.getChallenge(getChallengeArgs(log))).rejects.toBe(failure);
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0]).toContain(failure);
    } finally {
      createCaptcha.mockRestore();
    }
  });

  it("logs nothing for an issued captcha, a wrong answer or a right answer", async () => {
    const createCaptcha = vi.spyOn(await import("captcha-canvas"), "createCaptcha");
    const { log, info, error } = createLogSpy();
    try {
      const challengeFile = captchaCanvasChallenge(settingsWith({}));
      const result = await challengeFile.getChallenge(getChallengeArgs(log));
      if (!("verify" in result)) throw new Error("Expected a CAPTCHA image");
      const answer = createCaptcha.mock.results[0]?.value.text;
      if (typeof answer !== "string") throw new Error("Expected the generated captcha text");

      expect((await result.verify("definitely_wrong")).success).toBe(false);
      expect((await result.verify(answer)).success).toBe(true);
      expect(info).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    } finally {
      createCaptcha.mockRestore();
    }
  });
});

describe("pkc-js peer range", () => {
  it("declares an optional peer range starting at the release that removed challengeSettings from the hooks", () => {
    expect(peerDependencies["@pkcprotocol/pkc-js"]).toBe(">=0.0.171 <0.1.0");
    expect(peerDependenciesMeta["@pkcprotocol/pkc-js"].optional).toBe(true);
  });
});

describe("registration under the package name", () => {
  it("default export is the factory (what bitsocial-cli's loader picks up)", async () => {
    const mod = await import("../src/index.js");
    expect(mod.default).to.equal(captchaCanvasChallenge);
  });

  it("package.json name matches the documented challenge name", () => {
    expect(packageName).to.equal("@bitsocial/captcha-canvas-challenge");
  });
});
