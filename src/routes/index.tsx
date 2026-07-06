import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/Dashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nutrimilho — Controle de Limpeza | Gaveta de Resíduos do Imã" },
      {
        name: "description",
        content:
          "Dashboard de indicadores e registros de limpeza da gaveta de resíduos do imã — Nutrimilho.",
      },
      { property: "og:title", content: "Nutrimilho — Controle de Limpeza" },
      {
        property: "og:description",
        content: "Indicadores de conformidade e registros por equipamento e turno.",
      },
    ],
  }),
  component: Dashboard,
});
