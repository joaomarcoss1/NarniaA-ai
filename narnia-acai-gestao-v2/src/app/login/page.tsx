import { BrandLogo } from "@/components/BrandLogo";
export default function Login(){return <main className="relative grid min-h-screen place-items-center overflow-hidden bg-narnia-cream p-5">
 <div className="absolute inset-x-0 top-0 h-2 bg-narnia-gold"/><section className="card w-full max-w-md p-7 sm:p-9">
  <div className="mb-8 flex justify-center"><BrandLogo/></div><h1 className="text-center text-2xl font-bold text-narnia-950">Bem-vindo à gestão</h1>
  <p className="mt-2 text-center text-sm text-narnia-600">Acesso interno da equipe Nárnia Açaí.</p>
  <form action="/api/auth/login" method="post" className="mt-7 space-y-4"><div><label className="label" htmlFor="name">Digite seu nome</label><input className="input" id="name" name="name" autoComplete="name" required minLength={2} autoFocus/></div><button className="btn-gold w-full">Entrar</button></form>
  <p className="mt-6 text-center text-xs text-narnia-500">Uso exclusivo de pessoas autorizadas.</p>
 </section>
</main>}