# Testes de ponta a ponta

Cobrem o fluxo cadastro → login → contas → lançamentos → limite do plano Grátis →
assinatura do Premium → pagamento → cancelamento, no navegador, contra o
Nummia-Back de verdade e um banco PostgreSQL.

O Asaas é trocado por `support/asaas-stub.mjs`, um simulador da API v3 que
responde às mesmas rotas que o back-end usa e tem uma página de fatura com o
botão **Pagar**: ele confirma a cobrança e envia o webhook `PAYMENT_CONFIRMED`
para o back-end, como o sandbox faz.

## Rodar localmente

1. PostgreSQL com banco `nummia` (usuário e senha `nummia`).
2. Back-end (na pasta do Nummia-Back), apontando para o simulador:

   ```sh
   ./mvnw -q -DskipTests package
   SPRING_PROFILES_ACTIVE=prod,supabase \
   DB_URL=jdbc:postgresql://localhost:5432/nummia DB_USERNAME=nummia DB_PASSWORD=nummia \
   JWT_SECRET=e2e-secret-e2e-secret-e2e-secret-0123456789 \
   CORS_ALLOWED_ORIGINS=http://localhost:5173 \
   ASAAS_API_KEY=e2e-asaas-key ASAAS_BASE_URL=http://localhost:4010/v3 \
   ASAAS_WEBHOOK_TOKEN=e2e-webhook-token RATE_LIMIT_ENABLED=false FREE_MAX_IMPORTS=1 PREMIUM_TRIAL_DAYS=0 \
   java -jar target/*.jar
   ```

3. Aqui: `npx playwright install chromium` (uma vez) e `npm run test:e2e`.
   O Playwright sobe o simulador do Asaas e o front sozinho.

Cada execução cria um usuário novo (`e2e+<timestamp>@nummia.test`), então dá
para rodar várias vezes no mesmo banco. Se o Chromium do Playwright não puder ser
baixado, aponte `PW_CHROMIUM_PATH` para um Chrome instalado.

No GitHub, o workflow `.github/workflows/e2e.yml` faz tudo isso em cada PR.
