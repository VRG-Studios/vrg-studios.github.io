// Os arquivos da demo ficam em pedaços no ramo "arquivos" do repositório (o GitHub não aceita mais de 100 MB por
// arquivo). Aqui o navegador baixa os pedaços, confere cada um e entrega o arquivo inteiro.
{
  const FONTE = window.FONTE_DEMO || 'https://raw.githubusercontent.com/VRG-Studios/vrg-studios.github.io/';
  const barra = document.getElementById('andamento');
  const [texto, trilho, fechar] = ['b', 'progress', 'button'].map(s => barra.querySelector(s));
  const detalhe = barra.querySelector('small');
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const mb = n => Math.round(n / 1e6);
  let baixando = null, trava = null, link = null;

  const aviso = e => e.preventDefault();
  const segurarTela = async () => { try { trava = await navigator.wakeLock.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (baixando && !document.hidden) segurarTela(); });

  async function pedaco(url, parte, sinal, avanco) {
    for (let vez = 0; ; vez++) {
      let lidos = 0;
      try {
        const r = await fetch(url, { signal: sinal });
        if (!r.ok) throw new Error(r.status);
        const leitor = r.body.getReader(), blocos = [];
        for (let b; !(b = await leitor.read()).done;) { blocos.push(b.value); lidos += b.value.length; avanco(b.value.length); }
        const blob = new Blob(blocos);
        const conta = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
        if ([...conta].map(x => x.toString(16).padStart(2, '0')).join('') !== parte.sha256) throw new Error('pedaço com defeito');
        return blob;
      } catch (e) {
        avanco(-lidos);
        if (sinal.aborted || vez === 6) throw e;
        detalhe.textContent = 'A conexão falhou. Tentando de novo…';
        await espera(2000 * (vez + 1));
      }
    }
  }

  function entregar(url, nome) {
    const a = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
  }

  async function baixar(sistema) {
    if (baixando) return;
    const meu = baixando = new AbortController();
    if (link) { URL.revokeObjectURL(link); link = null; }
    barra.hidden = false; barra.dataset.fim = ''; trilho.value = 0; fechar.textContent = 'Cancelar';
    texto.textContent = 'Preparando o download'; detalhe.textContent = '';
    addEventListener('beforeunload', aviso);
    segurarTela();
    try {
      const { arquivos } = await (await fetch('arquivos.json', { signal: meu.signal })).json();
      const arq = arquivos[sistema], total = arq.partes.reduce((s, p) => s + p.tamanho, 0);
      let feito = 0;
      const avanco = n => {
        feito += n; trilho.value = feito / total;
        detalhe.textContent = `${mb(feito)} de ${mb(total)} MB. Deixe esta página aberta até acabar.`;
      };
      texto.textContent = `Baixando ${arq.nome}`;
      const partes = [];
      for (const [i, p] of arq.partes.entries())
        partes.push(await pedaco(`${FONTE}${arq.commit}/${sistema}/${String(i).padStart(2, '0')}`, p, meu.signal, avanco));
      link = URL.createObjectURL(new Blob(partes, { type: arq.tipo }));
      entregar(link, arq.nome);
      texto.textContent = 'Pronto'; barra.dataset.fim = 'ok';
      detalhe.textContent = `${arq.nome} está nos seus downloads. Espere o navegador terminar de salvar antes de fechar a página.`;
    } catch (e) {
      if (meu.signal.aborted) barra.hidden = true;
      else { texto.textContent = 'O download parou'; detalhe.textContent = 'Confira a internet e o espaço livre no aparelho e toque em Baixar outra vez.'; }
    }
    fechar.textContent = 'Fechar';
    removeEventListener('beforeunload', aviso);
    trava?.release?.(); trava = null; baixando = null;
  }

  fechar.addEventListener('click', () => { if (baixando) baixando.abort(); else barra.hidden = true; });
  for (const b of document.querySelectorAll('.botao[data-sistema]'))
    b.addEventListener('click', e => { e.preventDefault(); baixar(b.dataset.sistema); });
}
