# Character World — optional HD generator
The GitHub Pages game runs fully without this service. The browser-based photo avatar is immediate, but approximate. This private integration is for genuinely generated textured 3D geometry and automatic humanoid rigging.

## Deploy
1. Import the K2 Games repository into Vercel as a new project; set **Root Directory** to `character-world-hd` and Framework Preset to Other. The function is at `/api/character-model`.
2. Add private environment variables `MESHY_API_KEY` (from your Meshy account) and `K2_CHARACTER_TOKEN` (a long random private token, minimum 24 characters). The optional `K2_ALLOWED_ORIGIN` defaults to `https://sportomax1.github.io`; set it to the deployed game's actual origin if different.
3. Deploy. Open Character World → Character Studio → HD / GLB. Enter the HTTPS function URL and private connection token. The token stays in the current page session and is not stored or bundled in the game.
4. Upload a clear full-body photo of an appropriately clothed person with consent. Choose Generate HD; your image is sent to your Vercel function and to Meshy only after you approve the upload. Keep the tab open while the two background jobs run.

Generation and rigging consume Meshy credits. Review provider pricing and privacy terms before using personal images. The service does not guarantee an exact likeness or successful rig: full-body photos with clearly separated limbs work best. If generation succeeds but rigging fails, download the generated GLB using the link in the studio. For a rigged model, the game attempts to import and save the returned walking and running GLB animations; if browser CORS prevents direct download, download the GLB manually and import it. No live Meshy account or API key was used to test the integration.

Reference documentation: https://docs.meshy.ai/en/api/v2/image-to-3d and https://docs.meshy.ai/en/api/v2/rigging
