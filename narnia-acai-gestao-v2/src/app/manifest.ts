import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nárnia Açaí Gestão",
    short_name: "Nárnia Gestão",
    description: "Gestão de vendas, estoque e despesas da Nárnia Açaí.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf8fc",
    theme_color: "#2c1533",
    lang: "pt-BR",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    shortcuts: [
      { name:"Nova venda", short_name:"Venda", url:"/vendas/nova", icons:[{src:"/brand/icon-192.png",sizes:"192x192",type:"image/png"}]},
      { name:"Nova despesa", short_name:"Despesa", url:"/despesas/nova", icons:[{src:"/brand/icon-192.png",sizes:"192x192",type:"image/png"}]}
    ]
  };
}
