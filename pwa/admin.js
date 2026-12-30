// Admin dentro do Hagah: só admin/equipe/pastor. Pastor só a própria
// igreja; equipe conforme liberações; admin geral. RLS decide no servidor.
(function(){
"use strict";
const esc=t=>String(t??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hoje=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"});
let papeisCache=null,papeisPara="";
let desbloqueadoAte=0,timerTrava=null,raizAtual=null;
function travar(){desbloqueadoAte=0;if(timerTrava)clearTimeout(timerTrava);timerTrava=null;
 if(raizAtual&&!document.querySelector("#aba-admin").hidden)render(raizAtual);}
function desbloquear(){desbloqueadoAte=Date.now()+5*60*1000;
 if(timerTrava)clearTimeout(timerTrava);timerTrava=setTimeout(travar,5*60*1000);}
document.addEventListener("visibilitychange",()=>{if(document.hidden)travar();});
window.addEventListener("pagehide",()=>{desbloqueadoAte=0;});
async function rpc(nome,args){const r=await HagahSupabase.rest("POST","/rest/v1/rpc/"+nome,args||{});return r;}
async function portaPin(raiz){
 const st=await rpc("admin_pin_status");
 if(!st.ok){raiz.innerHTML=`<div class="card"><h2>🛡️ Admin</h2><p class="muted">PIN ainda não está ativo no servidor.</p></div>`;return false;}
 const dados=st.dados||{};
 if(Date.now()<desbloqueadoAte)return true;
 const configurado=!!dados.configurado;
 raiz.innerHTML=`<div class="card"><h2>🔐 Admin</h2>
 <p class="muted">${configurado?"Digite seu PIN pessoal. Ele trava ao sair da aba, fechar o app ou depois de 5 minutos.":"Crie seu PIN pessoal de 4 a 8 números. Não compartilhe: cada pessoa tem o seu."}</p>
 <form id="adm-pin-form" class="hc-form">
 ${configurado?"":`<label>Novo PIN<input name="pin" inputmode="numeric" autocomplete="new-password" type="password" pattern="[0-9]{4,8}" required></label><label>Repita o PIN<input name="pin2" inputmode="numeric" autocomplete="new-password" type="password" pattern="[0-9]{4,8}" required></label>`}
 ${configurado?`<label>Seu PIN<input name="pin" inputmode="numeric" autocomplete="current-password" type="password" pattern="[0-9]{4,8}" required></label>`:""}
 <button>${configurado?"Desbloquear":"Criar meu PIN"}</button><p class="muted" id="adm-pin-status" role="status"></p></form>
 ${configurado?`<details><summary>Esqueci meu PIN</summary><form id="adm-pin-rec" class="hc-form">
 <label>Código de recuperação<input name="codigo" autocomplete="off" required></label>
 <label>Novo PIN<input name="pin" inputmode="numeric" type="password" pattern="[0-9]{4,8}" required></label>
 <button class="secundario">Recuperar com meu código</button></form>
 <p class="muted">Sem o código, peça ao admin geral para redefinir seu PIN. Ele não vê nem escolhe sua senha; você cria outra.</p></details>`:""}
 </div>`;
 const status=t=>{const e=raiz.querySelector("#adm-pin-status");if(e)e.textContent=t;};
 const mostrarCodigo=c=>{raiz.innerHTML=`<div class="card"><h2>🔐 Código de recuperação</h2>
  <p>Guarde este código só para você. Ele aparece uma vez e serve para trocar o PIN se esquecer.</p>
  <p><strong style="font-size:24px;letter-spacing:2px">${esc(c)}</strong></p>
  <button id="adm-pin-ok">Guardei, entrar no Admin</button></div>`;
  raiz.querySelector("#adm-pin-ok").onclick=()=>{desbloquear();render(raiz);};}
 raiz.querySelector("#adm-pin-form").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
  if(!configurado){
   if(f.get("pin")!==f.get("pin2")){status("Os PINs não conferem.");return;}
   const r=await rpc("admin_pin_definir",{pin:f.get("pin")});
   if(!r.ok){const m=r.dados&&r.dados.message;status(m&&/PIN|acesso/i.test(m)?m:"Não consegui criar o PIN no servidor. Tente de novo; se continuar, avise o admin geral.");return;}
   mostrarCodigo(r.dados.codigo_recuperacao);return;}
  const r=await rpc("admin_pin_verificar",{pin:f.get("pin")});
  if(r.ok&&r.dados&&r.dados.ok){desbloquear();render(raiz);}
  else status(r.dados&&r.dados.bloqueado_ate?"Muitas tentativas. Aguarde 5 minutos.":"PIN incorreto.");};
 const rec=raiz.querySelector("#adm-pin-rec");
 if(rec)rec.onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
  const r=await rpc("admin_pin_recuperar",{codigo:f.get("codigo"),pin_novo:f.get("pin")});
  if(!r.ok){status("Código incorreto.");return;}mostrarCodigo(r.dados.codigo_recuperacao);};
 return false;
}
async function papeis(force){
 const s=window.HagahSupabase&&HagahSupabase.sessao();
 if(!s||!s.id){papeisCache=[];papeisPara="";return[];}
 if(!force&&papeisCache&&papeisPara===s.id)return papeisCache;
 const r=await HagahSupabase.rest("GET","/rest/v1/papeis?select=id,papel,igreja_id,titulo,pode_aprovar,pode_gerenciar,ativo&perfil_id=eq."+encodeURIComponent(s.id)+"&ativo=eq.true");
 papeisCache=r.ok&&Array.isArray(r.dados)?r.dados.filter(p=>["admin","equipe","pastor"].includes(p.papel)):[];
 papeisPara=s.id;return papeisCache;
}
async function temAcesso(){return (await papeis()).length>0;}
function rest(m,p,b,o){return HagahSupabase.rest(m,p,b,o);}
async function lista(p){const r=await rest("GET",p);return r.ok&&Array.isArray(r.dados)?r.dados:[];}
function campo(rotulo,inner){return `<label>${esc(rotulo)}${inner}</label>`;}
function opcoes(itens,sel){return itens.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(sel)?"selected":""}>${esc(n)}</option>`).join("");}
async function render(raiz){raizAtual=raiz;
 const s=HagahSupabase&&HagahSupabase.sessao(),ps=await papeis(true);
 if(!s||!ps.length){raiz.innerHTML=`<div class="card"><h2>Admin</h2><p class="muted">Área só para admin, equipe e pastores.</p></div>`;return;}
 if(!(await portaPin(raiz)))return;
 const ehAdmin=ps.some(p=>p.papel==="admin");
 const equipe=ps.filter(p=>p.papel==="equipe");
 const podeAprovar=ehAdmin||equipe.some(p=>p.pode_aprovar);
 const podeGerenciar=ehAdmin||equipe.some(p=>p.pode_gerenciar);
 const pastorIgrejas=[...new Set(ps.filter(p=>p.papel==="pastor"&&p.igreja_id).map(p=>p.igreja_id))];
 let igrejas=await lista("/rest/v1/igrejas?select=id,nome,cidade,estado,endereco,denominacao,detalhes,logo_url,igreja_mae_id,ativa&order=cidade.asc,nome.asc");
 if(!ehAdmin&&!equipe.length)igrejas=igrejas.filter(i=>pastorIgrejas.includes(i.id));
 const nomeIgreja=id=>(igrejas.find(i=>i.id===id)||{}).nome||"Geral";
 let escopo=ehAdmin||equipe.length?"":(pastorIgrejas[0]||"");
 const livros=await fetch("dados/livros.json").then(r=>r.ok?r.json():[]).catch(()=>[]);
 raiz.innerHTML=`<div class="card"><h2>🛡️ Admin</h2>
 <p class="muted">${ehAdmin?"Administrador geral":equipe.length?"Equipe do Hagah":"Pastor — só a sua igreja"}. Tudo aqui respeita o seu nível.</p>
 <label>Âmbito<select id="adm-escopo">${ehAdmin||equipe.length?`<option value="">Geral / todas</option>`:""}${igrejas.map(i=>`<option value="${i.id}">${esc(i.nome)} — ${esc(i.cidade||"")}</option>`).join("")}</select></label>
 <p class="muted" id="adm-status" role="status"></p><div class="linha"><button class="secundario" id="adm-travar">🔒 Travar agora</button><button class="secundario" id="adm-trocar-pin">Trocar meu PIN</button></div></div><div id="adm-corpo"></div>`;
 const sel=raiz.querySelector("#adm-escopo");sel.value=escopo;
 raiz.querySelector("#adm-travar").onclick=travar;
 raiz.querySelector("#adm-trocar-pin").onclick=async()=>{
  const atual=prompt("PIN atual");if(!atual)return;
  const novo=prompt("Novo PIN (4 a 8 números)");if(!novo)return;
  const r=await rpc("admin_pin_definir",{pin:novo,pin_atual:atual});
  if(!r.ok){alert("Não consegui trocar. Confira o PIN atual.");return;}
  alert("PIN trocado. Novo código de recuperação (guarde só para você): "+r.dados.codigo_recuperacao);};
 const status=t=>{const e=raiz.querySelector("#adm-status");if(e)e.textContent=t;};
 const filtroIgreja=()=>escopo?`&igreja_id=eq.${encodeURIComponent(escopo)}`:(ehAdmin||equipe.length?"":"&igreja_id=is.null");
 const destino=()=>escopo||null;
 async function desenhar(){
  const corpo=raiz.querySelector("#adm-corpo");corpo.innerHTML=`<div class="card"><p class="muted">Carregando…</p></div>`;
  const [devs,avisos,comentarios,gracas,denuncias,membros,trocas]=await Promise.all([
   lista(`/rest/v1/devocionais?select=id,titulo,texto,autor_nome,igreja_id,audiencia,livro,capitulo,versiculo,valido_de,valido_ate,status,video_youtube&order=criado_em.desc&limit=100${filtroIgreja()}`),
   lista(`/rest/v1/avisos?select=id,titulo,texto,igreja_id,audiencia,valido_de,valido_ate,pausado,convite&order=criado_em.desc&limit=100${filtroIgreja()}`),
   lista(`/rest/v1/comentarios_dia?select=id,texto,perfil_id,igreja_id,status_moderacao,motivo_moderacao,criado_em&status_moderacao=eq.revisao&order=criado_em.asc&limit=100${escopo?`&igreja_id=eq.${escopo}`:""}`),
   lista(`/rest/v1/gracas_hoje?select=id,tipo,texto,referencia,midia_url,perfil_id,igreja_id,status_moderacao,motivo_moderacao,expira_em&expira_em=gt.${encodeURIComponent(new Date().toISOString())}&order=criado_em.desc&limit=100${escopo?`&igreja_id=eq.${escopo}`:""}`),
   lista(`/rest/v1/denuncias?select=id,comentario_id,motivo,criado_em&resolvida=eq.false&order=criado_em.asc&limit=100`),
   escopo?lista(`/rest/v1/vinculos_igreja?select=perfil_id,igreja_id,tipo,criado_em&igreja_id=eq.${escopo}&order=criado_em.desc&limit=300`):Promise.resolve([]),
   lista(`/rest/v1/trocas?select=id,igreja_id,tipo,data,livro,capitulo,versiculo,devocional_id,serie_titulo&order=data.desc&limit=100${filtroIgreja()}`)
  ]);
  const perfisIds=[...new Set([...comentarios,...gracas,...membros].map(x=>x.perfil_id).filter(Boolean))];
  const perfis=perfisIds.length?await lista(`/rest/v1/perfis?select=id,nome,cidade,igreja_id&id=in.(${perfisIds.join(",")})`):[];
  const nomePessoa=id=>{const p=perfis.find(x=>x.id===id);return p&&p.nome?p.nome:"Membro";};
  const livroOpts=selv=>livros.map(l=>`<option value="${l.codigo}" ${l.codigo===selv?"selected":""}>${esc(l.nome)}</option>`).join("");
  corpo.innerHTML=`
  <section class="card"><h2>📖 Devocional</h2><form id="adm-dev" class="hc-form">
   ${campo("Título",`<input name="titulo" required>`)}${campo("Texto humano",`<textarea name="texto" rows="6" required></textarea>`)}
   ${campo("Autor",`<input name="autor" value="${esc(s.nome||"")}" required>`)}
   <div class="hc-tres"><label>Livro<select name="livro">${livroOpts("JHN")}</select></label>
   <label>Capítulo<input name="capitulo" type="number" min="1" value="3" required></label>
   <label>Versículo<input name="versiculo" type="number" min="1" value="16" required></label></div>
   ${campo("YouTube (opcional)",`<input name="youtube" type="url">`)}
   <div class="hc-dois"><label>De<input name="de" type="date" value="${hoje()}"></label><label>Até<input name="ate" type="date" value="${hoje()}"></label></div>
   ${campo("Quem recebe",`<select name="audiencia">${opcoes([["membros","Só membros"],["membros_seguidores","Membros e seguidores"],["todos","Todos"]],"membros_seguidores")}</select>`)}
   <button>Enviar devocional</button></form>
   <h3>Aprovações e envios</h3>${devs.length?devs.map(d=>`<div class="hc-igreja"><span class="hc-nome"><strong>${esc(d.titulo)}</strong><div class="muted">${esc(d.status)} · ${esc(nomeIgreja(d.igreja_id))} · ${esc(d.autor_nome||"")} · ${esc(d.livro)} ${d.capitulo}:${d.versiculo} · ${esc(d.valido_de)} a ${esc(d.valido_ate)}</div><div>${esc(String(d.texto||"").slice(0,240))}</div></span>
   ${podeAprovar||pastorIgrejas.includes(d.igreja_id)?`<button data-dev-aprovar="${d.id}">Aprovar</button><button class="secundario" data-dev-recusar="${d.id}">Recusar</button>`:""}</div>`).join(""):`<p class="muted">Nenhum devocional neste âmbito.</p>`}
  </section>
  <section class="card"><h2>📣 Avisos</h2><form id="adm-aviso" class="hc-form">
   ${campo("Título",`<input name="titulo" required>`)}${campo("Texto",`<textarea name="texto" rows="4" required></textarea>`)}
   ${campo("Quem recebe",`<select name="audiencia">${opcoes([["membros","Só membros"],["membros_seguidores","Membros e seguidores"],["todos","Todos"]],"membros_seguidores")}</select>`)}
   <div class="hc-dois"><label>De<input name="de" type="date" value="${hoje()}"></label><label>Até<input name="ate" type="date" value="${hoje()}"></label></div>
   <label class="hc-check"><input name="convite" type="checkbox"> Convite</label><button>Publicar aviso</button></form>
   ${avisos.map(a=>`<div class="hc-igreja"><span class="hc-nome"><strong>${esc(a.titulo)}</strong><div class="muted">${a.pausado?"Pausado":"Ativo"} · ${esc(nomeIgreja(a.igreja_id))} · até ${esc(a.valido_ate)}</div><div>${esc(a.texto)}</div></span>
   <button class="secundario" data-aviso-pausar="${a.id}" data-pausado="${a.pausado}">${a.pausado?"Reativar":"Pausar"}</button><button class="secundario" data-aviso-apagar="${a.id}">Apagar</button></div>`).join("")||`<p class="muted">Nenhum aviso.</p>`}
  </section>
  <section class="card"><h2>🛡️ Moderação</h2><h3>Comentários em revisão</h3>
   ${comentarios.map(c=>`<div class="hc-comentario"><span><strong>${esc(nomePessoa(c.perfil_id))}</strong><div class="muted">${esc(c.motivo_moderacao||"revisão")} · ${esc(nomeIgreja(c.igreja_id))}</div><div>${esc(c.texto)}</div>
   <div class="hc-acoes"><button data-com-aprovar="${c.id}">Aprovar</button><button class="secundario" data-com-remover="${c.id}">Remover</button></div></span></div>`).join("")||`<p class="muted">Nenhum comentário segurado.</p>`}
   <h3>Denúncias</h3>${denuncias.map(d=>`<div class="hc-igreja"><span class="hc-nome">⚑ ${esc(d.motivo)}</span><button data-den-resolver="${d.id}">Resolver</button></div>`).join("")||`<p class="muted">Nenhuma denúncia aberta.</p>`}
   <h3>Graça de hoje</h3>${gracas.map(g=>`<div class="hc-igreja"><span class="hc-nome"><strong>${esc(g.tipo)} · ${esc(nomePessoa(g.perfil_id))}</strong><div class="muted">${esc(g.status_moderacao)} · ${esc(nomeIgreja(g.igreja_id))} · ${esc(g.referencia||"")}</div>
   ${g.midia_url&&g.tipo==="foto"?`<img src="${esc(g.midia_url)}" alt="" style="max-width:220px;border-radius:12px">`:""}<div>${esc(g.texto||"")}</div></span>
   ${g.status_moderacao!=="publicado"?`<button data-graca-aprovar="${g.id}">Aprovar</button>`:""}<button class="secundario" data-graca-remover="${g.id}">Remover</button></div>`).join("")||`<p class="muted">Nenhuma Graça ativa neste âmbito.</p>`}
  </section>
  ${escopo?`<section class="card"><h2>👥 Membros</h2>${membros.map(m=>`<div class="hc-igreja"><span class="hc-nome"><strong>${esc(nomePessoa(m.perfil_id))}</strong><div class="muted">${esc(m.tipo)}</div></span>
   ${ehAdmin||pastorIgrejas.includes(escopo)?`<button class="secundario" data-membro-remover="${m.perfil_id}">Remover vínculo</button>`:""}</div>`).join("")||`<p class="muted">Nenhum membro vinculado.</p>`}</section>`:""}
  ${ehAdmin?`<section class="card"><h2>⛪ Igrejas</h2><form id="adm-igreja" class="hc-form">
   <input type="hidden" name="id">${campo("Nome",`<input name="nome" required>`)}
   <div class="hc-dois"><label>Cidade<input name="cidade" required></label><label>Estado<input name="estado" maxlength="2"></label></div>
   ${campo("Endereço",`<input name="endereco">`)}${campo("Denominação",`<input name="denominacao">`)}
   ${campo("Igreja mãe (se for filial/congregação)",`<select name="igreja_mae_id"><option value="">Nenhuma — igreja mãe/independente</option>${igrejas.filter(i=>!i.igreja_mae_id).map(i=>`<option value="${i.id}">${esc(i.nome)} — ${esc(i.cidade||"")}</option>`).join("")}</select>`)}
   ${campo("Detalhes públicos",`<textarea name="detalhes" rows="3"></textarea>`)}
   ${campo("Logo da igreja (URL)",`<input name="logo_url" type="url" placeholder="https://…">`)}
   ${campo("Enviar logo (imagem leve, até 2 MB)",`<input name="logo_arquivo" type="file" accept="image/jpeg,image/png,image/webp">`)}
   <div id="adm-logo-preview" class="muted">Sem logo, o app mostra as iniciais da igreja.</div>
   <label class="hc-check"><input name="ativa" type="checkbox" checked> Ativa</label><button>Salvar igreja</button></form>
   ${igrejas.map(i=>`<div class="hc-igreja">${i.logo_url?`<img src="${esc(i.logo_url)}" alt="" loading="lazy" style="width:44px;height:44px;border-radius:12px;object-fit:cover;flex:none">`:""}<span class="hc-nome"><strong>${esc(i.nome)}</strong><div class="muted">${i.igreja_mae_id?"↳ congregação de "+esc(nomeIgreja(i.igreja_mae_id))+" · ":""}${esc(i.cidade||"")}/${esc(i.estado||"")} · ${i.ativa?"ativa":"inativa"}</div></span><button class="secundario" data-igreja-editar="${i.id}">Editar</button></div>`).join("")}
   <h3>Papéis</h3><div id="adm-papeis"><p class="muted">Carregando papéis…</p></div></section>`:""}
  ${ehAdmin||podeGerenciar||pastorIgrejas.length?`<section class="card"><h2>🗓️ Trocas do dia/semana</h2><form id="adm-troca" class="hc-form">
   ${campo("Tipo",`<select name="tipo">${opcoes([["dia","Dia"],["semana","Semana"]],"dia")}</select>`)}
   ${campo("Data",`<input name="data" type="date" value="${hoje()}">`)}
   <div class="hc-tres"><label>Livro<select name="livro">${livroOpts("PSA")}</select></label><label>Capítulo<input name="capitulo" type="number" min="1" value="23"></label><label>Versículo<input name="versiculo" type="number" min="1" value="1"></label></div>
   ${campo("Série (opcional)",`<input name="serie">`)}<button>Salvar troca</button></form>
   ${trocas.map(t=>`<div class="hc-igreja"><span class="hc-nome"><strong>${esc(t.tipo)} · ${esc(t.data)}</strong><div class="muted">${esc(nomeIgreja(t.igreja_id))} · ${esc(t.livro||"")} ${t.capitulo||""}:${t.versiculo||""} ${esc(t.serie_titulo||"")}</div></span><button class="secundario" data-troca-apagar="${t.id}">Apagar</button></div>`).join("")||`<p class="muted">Nenhuma troca.</p>`}</section>`:""}`;
  const agir=async(promessa,ok)=>{const r=await promessa;status(r&&r.ok?ok:"Não consegui agora. Confira seu nível de acesso.");if(r&&r.ok)desenhar();};
  corpo.querySelector("#adm-dev").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
   agir(rest("POST","/rest/v1/devocionais",{autor_id:s.id,autor_nome:f.get("autor"),igreja_id:destino(),audiencia:destino()?f.get("audiencia"):"geral",titulo:f.get("titulo"),texto:f.get("texto"),video_youtube:f.get("youtube")||null,livro:f.get("livro"),capitulo:+f.get("capitulo"),versiculo:+f.get("versiculo"),valido_de:f.get("de"),valido_ate:f.get("ate"),status:"pendente"}),"Devocional enviado para aprovação.");};
  corpo.querySelector("#adm-aviso").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
   agir(rest("POST","/rest/v1/avisos",{autor_id:s.id,igreja_id:destino(),audiencia:destino()?f.get("audiencia"):"todos",titulo:f.get("titulo"),texto:f.get("texto"),convite:f.get("convite")==="on",valido_de:f.get("de"),valido_ate:f.get("ate")}),"Aviso publicado.");};
  const trocaForm=corpo.querySelector("#adm-troca");
  if(trocaForm)trocaForm.onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
   agir(rest("POST","/rest/v1/trocas?on_conflict=igreja_id,tipo,data",{igreja_id:destino(),tipo:f.get("tipo"),data:f.get("data"),livro:f.get("livro"),capitulo:+f.get("capitulo"),versiculo:+f.get("versiculo"),serie_titulo:f.get("serie")||null,criado_por:s.id},{prefer:"resolution=merge-duplicates,return=minimal"}),"Troca salva.");};
  corpo.querySelectorAll("[data-dev-aprovar]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/devocionais?id=eq.${b.dataset.devAprovar}`,{status:"aprovado",aprovado_por:s.id}),"Devocional aprovado."));
  corpo.querySelectorAll("[data-dev-recusar]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/devocionais?id=eq.${b.dataset.devRecusar}`,{status:"recusado",aprovado_por:s.id}),"Devocional recusado."));
  corpo.querySelectorAll("[data-aviso-pausar]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/avisos?id=eq.${b.dataset.avisoPausar}`,{pausado:b.dataset.pausado!=="true"}),"Aviso atualizado."));
  corpo.querySelectorAll("[data-aviso-apagar]").forEach(b=>b.onclick=()=>agir(rest("DELETE",`/rest/v1/avisos?id=eq.${b.dataset.avisoApagar}`),"Aviso apagado."));
  const moderarComentario=(id,aprovar)=>agir(rest("PATCH",`/rest/v1/comentarios_dia?id=eq.${id}`,aprovar?{status_moderacao:"publicado",removido:false,motivo_moderacao:null,moderado_por:s.id,moderado_em:new Date().toISOString()}:{status_moderacao:"removido",removido:true,moderado_por:s.id,moderado_em:new Date().toISOString()}),aprovar?"Comentário aprovado.":"Comentário removido.");
  corpo.querySelectorAll("[data-com-aprovar]").forEach(b=>b.onclick=()=>moderarComentario(b.dataset.comAprovar,true));
  corpo.querySelectorAll("[data-com-remover]").forEach(b=>b.onclick=()=>moderarComentario(b.dataset.comRemover,false));
  corpo.querySelectorAll("[data-den-resolver]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/denuncias?id=eq.${b.dataset.denResolver}`,{resolvida:true,resolvida_por:s.id}),"Denúncia resolvida."));
  corpo.querySelectorAll("[data-graca-aprovar]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/gracas_hoje?id=eq.${b.dataset.gracaAprovar}`,{status_moderacao:"publicado",motivo_moderacao:null}),"Graça aprovada."));
  corpo.querySelectorAll("[data-graca-remover]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/gracas_hoje?id=eq.${b.dataset.gracaRemover}`,{status_moderacao:"removido"}),"Graça removida."));
  corpo.querySelectorAll("[data-membro-remover]").forEach(b=>b.onclick=()=>agir(rest("DELETE",`/rest/v1/vinculos_igreja?perfil_id=eq.${b.dataset.membroRemover}&igreja_id=eq.${escopo}`),"Vínculo removido."));
  corpo.querySelectorAll("[data-troca-apagar]").forEach(b=>b.onclick=()=>agir(rest("DELETE",`/rest/v1/trocas?id=eq.${b.dataset.trocaApagar}`),"Troca apagada."));
  if(ehAdmin){
   const form=corpo.querySelector("#adm-igreja");
   corpo.querySelectorAll("[data-igreja-editar]").forEach(b=>b.onclick=()=>{const i=igrejas.find(x=>x.id===b.dataset.igrejaEditar);if(!i)return;
    ["id","nome","cidade","estado","endereco","denominacao","detalhes","logo_url","igreja_mae_id"].forEach(k=>form.elements[k].value=i[k]||"");form.elements.ativa.checked=!!i.ativa;
    [...form.elements.igreja_mae_id.options].forEach(o=>o.disabled=o.value===i.id);
    const pv=corpo.querySelector("#adm-logo-preview");if(pv)pv.innerHTML=i.logo_url?`<img src="${esc(i.logo_url)}" alt="Logo atual" style="width:64px;height:64px;border-radius:16px;object-fit:cover">`:"Sem logo, o app mostra as iniciais da igreja.";
    form.scrollIntoView({behavior:"smooth"});});
   async function logoLeve(arquivo){
    if(!arquivo||!arquivo.size)return null;
    if(arquivo.size>2*1024*1024)throw new Error("logo grande");
    try{
     const bmp=await createImageBitmap(arquivo);
     const escala=Math.min(1,512/Math.max(bmp.width,bmp.height));
     const cv=document.createElement("canvas");
     cv.width=Math.max(1,Math.round(bmp.width*escala));
     cv.height=Math.max(1,Math.round(bmp.height*escala));
     cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);
     const blob=await new Promise(r=>cv.toBlob(r,"image/webp",.86));
     if(blob&&blob.size<arquivo.size)return {blob,tipo:"image/webp",ext:"webp"};
    }catch(e){}
    return {blob:arquivo,tipo:arquivo.type||"image/jpeg",
      ext:(arquivo.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg"};
   }
   form.onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),id=f.get("id");
    const dados={nome:f.get("nome"),cidade:f.get("cidade"),estado:f.get("estado")||null,endereco:f.get("endereco")||null,denominacao:f.get("denominacao")||null,detalhes:f.get("detalhes")||null,logo_url:f.get("logo_url")||null,igreja_mae_id:f.get("igreja_mae_id")||null,ativa:f.get("ativa")==="on",atualizado_em:new Date().toISOString()};
    const arquivo=form.elements.logo_arquivo&&form.elements.logo_arquivo.files[0];
    try{
     let igrejaId=id;
     if(arquivo&&arquivo.size&&!igrejaId){
      const criada=await rest("POST","/rest/v1/igrejas",{...dados,criada_por:s.id},{prefer:"return=representation"});
      if(!criada.ok||!criada.dados||!criada.dados[0])throw new Error("criar");
      igrejaId=criada.dados[0].id;
     }
     if(arquivo&&arquivo.size){
      status("Enviando logo…");
      const leve=await logoLeve(arquivo);
      const cfg=HagahSupabase.config();
      const caminho=igrejaId+"/"+Date.now()+"."+leve.ext;
      const up=await fetch(cfg.url+"/storage/v1/object/igrejas-logos/"+caminho,
       {method:"POST",headers:{apikey:cfg.anon,Authorization:"Bearer "+s.token,"Content-Type":leve.tipo},body:leve.blob});
      if(!up.ok)throw new Error("upload logo");
      dados.logo_url=cfg.url+"/storage/v1/object/public/igrejas-logos/"+caminho;
     }
     const r=igrejaId?await rest("PATCH",`/rest/v1/igrejas?id=eq.${igrejaId}`,dados)
       :await rest("POST","/rest/v1/igrejas",{...dados,criada_por:s.id});
     if(!r.ok)throw new Error("salvar");
     status("Igreja salva.");
     igrejas=await lista("/rest/v1/igrejas?select=id,nome,cidade,estado,endereco,denominacao,detalhes,logo_url,igreja_mae_id,ativa&order=cidade.asc,nome.asc");desenhar();
    }catch(err){status(err&&err.message==="logo grande"?"Logo grande demais (máximo 2 MB).":"Não consegui salvar a igreja ou enviar a logo.");}};
   const [todosPapeis,todosPerfis]=await Promise.all([
    lista("/rest/v1/papeis?select=id,perfil_id,papel,igreja_id,titulo,pode_aprovar,pode_gerenciar,ativo&order=criado_em.desc&limit=300"),
    lista("/rest/v1/perfis?select=id,nome,cidade,igreja_id&order=nome.asc&limit=500")]);
   const caixa=corpo.querySelector("#adm-papeis");
   if(caixa){caixa.innerHTML=`<form id="adm-papel" class="hc-form">
    ${campo("Pessoa",`<select name="perfil">${todosPerfis.map(p=>`<option value="${p.id}">${esc(p.nome||"Sem nome")} — ${esc(p.cidade||"")}</option>`).join("")}</select>`)}
    ${campo("Papel",`<select name="papel">${opcoes([["pastor","Pastor"],["equipe","Equipe"],["admin","Admin"]],"pastor")}</select>`)}
    ${campo("Igreja",`<select name="igreja"><option value="">Geral</option>${igrejas.map(i=>`<option value="${i.id}">${esc(i.nome)}</option>`).join("")}</select>`)}
    ${campo("Título",`<select name="titulo"><option value="">Sem título</option>${opcoes([["Pastor","Pastor"],["Pastor titular","Pastor titular"],["Pastora","Pastora"],["Pastora titular","Pastora titular"]],"")}</select>`)}
    <label class="hc-check"><input name="aprovar" type="checkbox"> Pode aprovar</label>
    <label class="hc-check"><input name="gerenciar" type="checkbox"> Pode gerenciar</label>
    <button>Conceder papel</button></form>
    ${todosPapeis.map(p=>{const pessoa=todosPerfis.find(x=>x.id===p.perfil_id);return `<div class="hc-igreja"><span class="hc-nome"><strong>${esc(pessoa&&pessoa.nome||"Pessoa")}</strong><div class="muted">${esc(p.papel)} · ${esc(nomeIgreja(p.igreja_id))} · ${p.ativo?"ativo":"inativo"}${p.pode_aprovar?" · aprova":""}${p.pode_gerenciar?" · gerencia":""}</div></span>
    <button class="secundario" data-papel-ativo="${p.id}" data-ativo="${p.ativo}">${p.ativo?"Desativar":"Ativar"}</button><button class="secundario" data-pin-reset="${p.perfil_id}">Redefinir PIN</button></div>`;}).join("")}`;
    caixa.querySelector("#adm-papel").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),papel=f.get("papel");
     agir(rest("POST","/rest/v1/papeis",{perfil_id:f.get("perfil"),papel,igreja_id:papel==="pastor"?f.get("igreja"):null,titulo:papel==="pastor"?(f.get("titulo")||null):null,pode_aprovar:f.get("aprovar")==="on",pode_gerenciar:f.get("gerenciar")==="on",ativo:true}),"Papel concedido.");};
    caixa.querySelectorAll("[data-pin-reset]").forEach(b=>b.onclick=async()=>{const r=await rpc("admin_pin_redefinir_outro",{alvo:b.dataset.pinReset});status(r.ok?"PIN apagado. A pessoa cria outro ao entrar.":"Não consegui redefinir.");});
    caixa.querySelectorAll("[data-papel-ativo]").forEach(b=>b.onclick=()=>agir(rest("PATCH",`/rest/v1/papeis?id=eq.${b.dataset.papelAtivo}`,{ativo:b.dataset.ativo!=="true"}),"Papel atualizado."));}
  }
 }
 sel.onchange=()=>{escopo=sel.value;desenhar();};
 desenhar();
}
window.HagahAdmin={render,papeis,temAcesso,travar};
})();
