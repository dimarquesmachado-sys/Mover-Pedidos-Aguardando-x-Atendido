"""A partir da raiz do Mover. Playwright com Chromium, cada resposta da página é local.
Prepara o estado do intervalo já carregado e usa o botão de exportar da página."""
import datetime, json, os, pathlib, subprocess, xml.etree.ElementTree as ET
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
def painel(emp):
    return subprocess.check_output(['node','-e',"""process.stdout.write(require('./lib/checkout/painel/empresas').painelDaEmpresa(process.argv[1],{defaultAliq:{'2026-12':10}}))""",emp],text=True)
def conferir(browser,emp,pref,html,caso):
    page=browser.new_page(timezone_id='America/Sao_Paulo',locale='pt-BR',service_workers='block')
    page.clock.set_fixed_time(datetime.datetime(2027,1,1,17,tzinfo=datetime.timezone.utc))
    erros,avisos,downloads,paginas=[],[],[],[]
    page.on('pageerror',lambda e:erros.append(str(e)[:180]))
    page.on('download',lambda d:downloads.append(d))
    def dialogo(d):
        avisos.append(d.type)
        d.dismiss()
    page.on('dialog',dialogo)
    def atender(r):
        u=urlparse(r.request.url)
        if u.hostname!='prova.invalid':return r.abort()
        if u.path==pref+'/dashboard':return r.fulfill(content_type='text/html; charset=utf-8',body=html)
        if u.path=='/comum/chart-4.4.1.umd.js':return r.fulfill(content_type='text/javascript',path='public/comum/chart-4.4.1.umd.js')
        if u.path==pref+'/historico':return r.fulfill(json={'itens':[dict(id=1,numero='1',valor=40,conferido_em='2027-01-01T16:00:00.000Z',itens=[dict(sku='QA',qtd=1,valor_total=40,custo=20)])],'vendas_bling':[]})
        if u.path==pref+'/config-fiscal':return r.fulfill(json={'config':{'aliquotas':{'2026-12':10},'taxas':{}}})
        if u.path==pref+'/historico-linhas':
            pg=int(parse_qs(u.query)['pagina'][0])
            paginas.append(pg)
            if pg==2 and caso=='erro':return r.fulfill(status=502,json={'ok':False,'erro':'falha simulada'})
            pedidos=[dict(numero=str(i),canal='ml',vnota=100,custo=40,comissao=10,imposto=10,frete=0,margem=40,data='2026-12-01') for i in (range(1,201) if pg==1 else [201])]
            return r.fulfill(json=dict(ok=True,pagina=pg,total_pedidos=201,total_paginas=2,pedidos=pedidos))
        if r.request.resource_type in ['fetch','xhr']:return r.fulfill(json={'ok':False,'itens':[]})
        return r.abort()
    page.route('**/*',atender)
    page.goto('http://prova.invalid'+pref+'/dashboard',wait_until='networkidle')
    btn=page.locator('button[onclick*="baixarCSV"]').first
    iv=page.evaluate("""cancelar=>{anPer='anoant';anSku=cancelar?'produto':'';anCanal='ml';const iv=anIntervalo();HIST={...iv};document.querySelector('button[onclick*=baixarCSV]').click();return iv}""",caso=='cancelar')
    assert iv=={'de':'2026-01-01','ate':'2026-12-31'},iv
    for _ in range(120):
        if downloads or avisos:
            break
        page.wait_for_timeout(100)
    page.wait_for_timeout(200)
    if caso!='cancelar' and not avisos and not downloads:
        raise RuntimeError("Sem resposta ao download no prazo do teste")
    cont=[]
    for d in downloads:
        obj=ET.fromstring(pathlib.Path(d.path()).read_bytes().decode('utf-8-sig'))
        cont.append(len(obj.findall('.//{*}Row'))-1)
    print(json.dumps(dict(empresa=emp,caso=caso,intervalo=iv,paginas=paginas,excel=cont,avisos=avisos,desabilitado=btn.is_disabled(),erros=erros)),flush=True)
    desabilitado=btn.is_disabled()
    page.close()
    return not erros and ((caso=='controle' and cont==[201]) or (caso=='erro' and not cont and bool(avisos)) or (caso=='cancelar' and not cont and not paginas and 'confirm' in avisos and not desabilitado))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--disable-background-networking'])
    print('Chromium',b.version)
    situacoes=[]
    for emp,pref in [('good','/good-checkout-offline'),('girassol','/girassol-backup-offline'),('ambtotal','/amb-checkout-offline')]:
        html=painel(emp)
        for caso in ['controle','erro','cancelar']:situacoes.append(conferir(b,emp,pref,html,caso))
    b.close()
    assert all(situacoes),situacoes
