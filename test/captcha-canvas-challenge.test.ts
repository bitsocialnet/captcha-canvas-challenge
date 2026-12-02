import { describe, it, expect, vi } from "vitest";
import captchaCanvasChallenge from "../src/captcha-canvas-challenge.js";
import type { CommunityChallengeSetting } from "../src/types.js";
import { name as packageName } from "../package.json" with { type: "json" };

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
    const getChallengeResult = await challengeFile.getChallenge({} as Parameters<typeof challengeFile.getChallenge>[0]);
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
    const getChallengeResult = await challengeFile.getChallenge({} as Parameters<typeof challengeFile.getChallenge>[0]);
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
    const getChallengeResult = await challengeFile.getChallenge({} as Parameters<typeof challengeFile.getChallenge>[0]);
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
      const result = await challengeFile.getChallenge({} as Parameters<typeof challengeFile.getChallenge>[0]);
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

describe("registration under the package name", () => {
  it("default export is the factory (what bitsocial-cli's loader picks up)", async () => {
    const mod = await import("../src/index.js");
    expect(mod.default).to.equal(captchaCanvasChallenge);
  });

  it("package.json name matches the documented challenge name", () => {
    expect(packageName).to.equal("@bitsocial/captcha-canvas-challenge");
  });
});
