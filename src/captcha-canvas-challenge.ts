import type {
  ChallengeFileInput,
  ChallengeInput,
  ChallengeResultInput,
  GetChallengeArgsInput,
  CommunityChallengeSetting
} from "./types.js";
import type { SetCaptchaOption } from "captcha-canvas/dist/constants.js";
import { validateCharacterCount, validateColor, validateDimensions } from "captcha-canvas/dist/validation.js";

type Logger = GetChallengeArgsInput["log"];

const optionInputs = <NonNullable<ChallengeFileInput["optionInputs"]>>[
  {
    option: "characters",
    label: "Characters",
    description: "Amount of characters of the captcha.",
    default: "6",
    placeholder: "example: 6"
  },
  {
    option: "height",
    label: "Height",
    description: "Height of the captcha in pixels.",
    default: "100",
    placeholder: "example: 100"
  },
  {
    option: "width",
    label: "Width",
    description: "Width of the captcha in pixels.",
    default: "300",
    placeholder: "example: 300"
  },
  {
    option: "colors",
    label: "Colors",
    description: "Colors of the captcha text as hex comma separated values.",
    default: "#32cf7e",
    placeholder: "example: #ff0000,#00ff00,#0000ff"
  }
];

const type: ChallengeInput["type"] = "image/png";

const description = "make custom image captcha";

interface CaptchaOptions {
  width: number;
  height: number;
  characters: number;
  colors: string[];
}

/**
 * Reads the community's options and checks them against captcha-canvas's own limits, which `createCaptcha`
 * does not enforce itself. An unset or empty option means its default. Throws on the first invalid option.
 */
const parseOptions = (challengeSettings: CommunityChallengeSetting): CaptchaOptions => {
  const options = challengeSettings?.options;
  const width = options?.width ? Number(options.width) : 300;
  const height = options?.height ? Number(options.height) : 100;
  const characters = options?.characters ? Number(options.characters) : 6;
  const colors = options?.colors ? options.colors.split(",").map((color) => color.trim()) : ["#32cf7e"];

  const check = (optionNames: string, validateOption: () => void): void => {
    try {
      validateOption();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid captcha-canvas challenge option ${optionNames}: ${reason}`, { cause: error });
    }
  };
  check("width/height", () => validateDimensions(width, height));
  check("characters", () => validateCharacterCount(characters));
  for (const color of colors) check("colors", () => validateColor(color, "colors"));

  return { width, height, characters, colors };
};

const getChallenge = async (challengeSettings: CommunityChallengeSetting, log: Logger): Promise<ChallengeInput> => {
  // Not caught or logged here: pkc-js logs a thrown getChallenge, and the options never reach the canvas.
  const { width, height, characters, colors } = parseOptions(challengeSettings);

  let text: string;
  let imageBase64: string;
  try {
    const { createCaptcha } = await import("captcha-canvas");
    // setCaptchaOptions https://captcha-canvas.js.org/global.html#SetCaptchaOptions
    const setCaptchaOptions: SetCaptchaOption = { characters, colors };
    const res = createCaptcha(width, height, { captcha: setCaptchaOptions });
    text = res.text;
    imageBase64 = (await res.image).toString("base64");
  } catch (error) {
    // Never log the captcha text: the log buffer is readable by every client of the node's RPC server.
    log.error("Failed to generate the captcha image", error);
    throw error;
  }

  const verify = async (_answer: string): Promise<ChallengeResultInput> => {
    if (text.toLowerCase() === _answer.toLowerCase().trim()) {
      return { success: true };
    }
    return {
      success: false,
      error: "Wrong captcha."
    };
  };
  const challenge = imageBase64;
  return { challenge, verify, type, caseInsensitive: true };
};

// The factory runs on every load and every challenge request, so it must neither throw nor log.
function captchaCanvasChallenge({ challengeSettings }: { challengeSettings: CommunityChallengeSetting }): ChallengeFileInput {
  return {
    getChallenge: ({ log }) => getChallenge(challengeSettings, log),
    validateChallengeSettings: () => {
      parseOptions(challengeSettings);
    },
    optionInputs,
    type,
    description,
    caseInsensitive: true
  };
}

export { description, optionInputs };
export default captchaCanvasChallenge;
