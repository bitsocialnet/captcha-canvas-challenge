# @bitsocial/captcha-canvas-challenge

Standalone captcha canvas challenge extracted from `pkc-js`, packaged with independent dependencies.

## Security Warning

This captcha can be brute-forced easily and should not be used to protect a real community.

## Status

- `@pkcprotocol/pkc-js` is an optional peer dependency (`>=0.0.171`). This package imports only its TypeScript types, so nothing is installed for it, but the host that loads the challenge must be pkc-js 0.0.171 or newer: that release stopped passing `challengeSettings` to the hooks and always passes the `log` this package writes to.

## Requirements

- Node.js `>=22`
- `@pkcprotocol/pkc-js` `>=0.0.171` on the node that runs the community
- ESM-only environment

## Using captcha-canvas in your community

Community owners add the captcha-canvas challenge to their community settings. When enabled, every publication (post, reply, vote) requires the author to solve a captcha. The challenge is published as [`@bitsocial/captcha-canvas-challenge`](https://www.npmjs.com/package/@bitsocial/captcha-canvas-challenge) on npm.

The challenge name is the npm package name, `@bitsocial/captcha-canvas-challenge`, on every install path — that's the key in `PKC.challenges` and the value passed as `community.settings.challenges[].name`. `bitsocial challenge install` registers it this way automatically; manual registration should match.

### With pkc-js over RPC

If your RPC server is already running, first install the challenge on the server:

```bash
bitsocial challenge install @bitsocial/captcha-canvas-challenge
```

Then from your RPC client, connect and set the challenge on your community by name — no npm install or challenge registration needed on the client side:

```ts
import PKC from "@pkcprotocol/pkc-js";

const pkc = await PKC({
  pkcRpcClientsOptions: ["ws://localhost:9138"]
});

const community = await pkc.createCommunity({ address: "your-community-address.bso" });

await community.edit({
  settings: {
    challenges: [
      {
        name: "@bitsocial/captcha-canvas-challenge",
        options: {
          characters: "6",
          width: "300",
          height: "100",
          colors: "#32cf7e"
        }
      }
    ]
  }
});
```

### With pkc-js (TypeScript)

Install the challenge package:

```bash
npm install @bitsocial/captcha-canvas-challenge
```

Register the challenge and configure your community:

```typescript
import PKC from '@pkcprotocol/pkc-js'
import { captchaCanvasChallenge } from '@bitsocial/captcha-canvas-challenge'

// Register the challenge so it can be referenced by name
PKC.challenges['@bitsocial/captcha-canvas-challenge'] = captchaCanvasChallenge

const pkc = await PKC({ /* your pkc options */ })
const community = await pkc.createCommunity({ address: 'your-community.bso' })

await community.edit({
  settings: {
    challenges: [{
      name: '@bitsocial/captcha-canvas-challenge',
      options: {
        characters: '6',
        width: '300',
        height: '100',
        colors: '#32cf7e',
      }
    }]
  }
})
```

#### Challenge options

All option values must be strings (pkc-js challenge convention).

| Option | Default | Allowed values | Description |
|--------|---------|----------------|-------------|
| `characters` | `"6"` | Integer from 4 to 20 | Amount of characters of the captcha |
| `height` | `"100"` | 30 to 1000 | Height of the captcha in pixels |
| `width` | `"300"` | 50 to 2000 | Width of the captcha in pixels |
| `colors` | `"#32cf7e"` | Comma separated `#rgb` or `#rrggbb` values, or color names | Colors of the captcha text |

`width` divided by `height` must also be between 0.2 and 5, so `600` by `100` is rejected. An unset or empty option uses its default. `rgb(...)` and `rgba(...)` colors cannot be used, because the list is split on commas.

The limits are the ones [captcha-canvas](https://www.npmjs.com/package/captcha-canvas) defines.

#### What happens with an invalid option

- Creating a community or calling `community.edit()` with an invalid option throws, and nothing is saved. pkc-js checks the challenge on every edit, so a community that already has an invalid option refuses unrelated edits too, until an edit of `settings.challenges` fixes it.
- A community that already has an invalid option still starts, and emits an `error` event on every start.
- While the option is invalid, every challenge request fails instead of falling back to the default. Versions up to 0.1.7 ignored these limits, so check `characters` (at least 4) and the width to height ratio before upgrading.

#### Logging

The challenge writes to the `log` pkc-js passes it, so its lines are returned by `pkc.getLogs`. It logs a failure to generate the captcha image. It does not log issued captchas, answers or wrong answers.

### With bitsocial-cli

Install the challenge package:

```bash
bitsocial challenge install @bitsocial/captcha-canvas-challenge
```

Edit your community to use the challenge:

```bash
bitsocial community edit your-community.bso \
  '--settings.challenges[0].name' @bitsocial/captcha-canvas-challenge \
  '--settings.challenges[0].options.characters' '6' \
  '--settings.challenges[0].options.width' '300' \
  '--settings.challenges[0].options.height' '100' \
  '--settings.challenges[0].options.colors' '#32cf7e'
```

See the [bitsocial-cli documentation](https://github.com/bitsocialnet/bitsocial-cli) for full CLI reference.

## Scripts

```bash
npm run typecheck
npm run build
npm test
```

## Development

For development with pkc-js 0.0.194, use Node 22.23.5+ on 22.x, 24.22.3+ on 24.x, or 26.15.1+ on 26.x.
