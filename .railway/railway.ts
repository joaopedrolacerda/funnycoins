import { defineRailway, project, service } from "railway/iac";

// Este repositório cuida só do serviço funnycoins-web. O outro serviço tem o arquivo dele, no outro repositório,
// e o Postgres não é gerenciado por aqui. Não tire o `partial`: sem ele, o arquivo passa a valer para o
// projeto inteiro e o `railway config apply` apaga o que não estiver declarado.
export const partial = "funnycoins-web";

export default defineRailway(() => {
  const funnycoinsWeb = service("funnycoins-web", {
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: {
      healthcheckPath: "/health",
      healthcheckTimeout: 60,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    replicas: { sfo: 1 },
  });

  return project("charismatic-essence", {
    // As variáveis ficam só no painel do Railway.
    variables: { managed: false },
    resources: [funnycoinsWeb],
  });
});
