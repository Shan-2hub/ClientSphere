ClientSphere build-fix patch

HOW TO APPLY (Windows)
1. Download this ZIP.
2. Open the ZIP, select the apps folder inside it, and extract it into your existing project folder:
   C:\Users\Shan\OneDrive\Desktop\ClientSphere
3. When Windows asks whether to replace files, choose Replace the files in the destination.
4. This patch contains only five source files. It does not contain or overwrite .env, compose.yaml, frontend files, or your port settings. Your generated .env secrets are preserved.
5. In PowerShell opened at the ClientSphere folder, run:
   docker compose up --build -d
   docker compose ps

Files replaced:
- apps/api/src/routes/ai.ts
- apps/api/src/routes/auth.ts
- apps/api/src/routes/crm.ts
- apps/api/src/services/automation-dispatch.ts
- apps/worker/src/index.ts

The changes address the Prisma JSON input typings, lead update unchecked-input typing, missing audit import, and JWT expiry option typing found in the previous Docker build output. The local Docker build must still verify the fixes.
