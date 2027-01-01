"""Executar na raiz do Mover com Python+Playwright e Chromium. Toda URL da página é interceptada localmente."""
import datetime, json, os, pathlib, subprocess, xml.etree.ElementTree as ET
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
def painel(emp):
    return subprocess.check_output(['node','-e',"""process.stdout.write(require('./lib/checkout/painel/empresas').painelDaEmpresa(process.argv[1],{defaultAliq:{'2026-12':10}}))""",emp],text=True)
def dados(tipo):
    pedido=dict(id=111,numero='111',marketplace='mercadolivre',valor=200,tarifa_ml=30,frete_ml=10,conferido_em='2026-12-01T16:00:00.000Z',itens=[dict(sku='PROVA-A',qtd=1,valor_total=100,custo=20),dict(sku='PROVA-B',qtd=1,valor_total=100,custo=90)])
    if tipo=='margens':
        return dict(itens=[pedido],vendas_bling=[])
    t=dict(marketplace='tiktok',valor=100,conferido_em=pedido['conferido_em'],itens=[dict(sku='PROVA-C',qtd=1,valor_total=100,custo=40)],taxa_mkt=12,frete_mkt=1)
    return dict(itens=[dict(t,id=221,numero='221',cancelado=True),dict(t,id=222,numero='222')],vendas_bling=[dict(numero='221',cancelado_mkt=1,situacao='Devolvida',data='2026-12-01')])
def rodar(browser,emp,pref,tipo,largura):
    html=painel(emp)
    page=browser.new_page(timezone_id='America/Sao_Paulo',locale='pt-BR',viewport={'width':largura,'height':910},service_workers='block')
    erros=[]
    page.on('pageerror',lambda e:erros.append(str(e)[:140]))
    page.clock.set_fixed_time(datetime.datetime(2026,12,1,17,0,tzinfo=datetime.timezone.utc))
    def atender(route):
        u=urlparse(route.request.url)
        if u.hostname!='prova.invalid':
            return route.abort()
        if u.path==pref+'/dashboard':
            return route.fulfill(content_type='text/html; charset=utf-8',body=html)
        if u.path=='/comum/chart-4.4.1.umd.js':
            return route.fulfill(content_type='text/javascript',path='public/comum/chart-4.4.1.umd.js')
        if u.path==pref+'/historico':
            return route.fulfill(json=dados(tipo))
        if u.path==pref+'/config-fiscal':
            return route.fulfill(json={'config':{'aliquotas':{'2026-12':10},'taxas':{}}})
        if route.request.resource_type in ['fetch','xhr']:
            return route.fulfill(json={'ok':False,'itens':[]})
        return route.abort()
    page.route('**/*',atender)
    page.goto('http://prova.invalid'+pref+'/dashboard')
    page.wait_for_selector('#tProd tr',state='attached',timeout=10000)
    if not page.locator('#tProd').count():raise ValueError((page.locator('#app').inner_text()[:230],erros))
    print(emp,largura,tipo,'tabela',page.locator('#tProd').text_content()[:400])
    if tipo=='analise':
        chip=page.locator('#anLPChips button').filter(has_text='Lucro').first
        print('filtro',chip.text_content())
        chip.click(timeout=3000)
        print('resumo',page.locator('#anResumo').text_content()[:235])
        with page.expect_download(timeout=3500) as dl:
            page.locator('button[onclick*="baixarCSV"]').first.evaluate('b=>b.click()')
        obj=ET.fromstring(pathlib.Path(dl.value.path()).read_bytes().decode('utf-8-sig'))
        linhas=[[a.findtext('{*}Data',default='') for a in row.findall('{*}Cell')] for row in obj.findall('.//{*}Row')]
        print('Excel baixado',[[l[k] for k in [3,9,12,16,17,21]] for l in linhas if len(l)>21])
    if tipo=='margens':
        print('Top', page.evaluate('_topProds.map(p=>[p.sku,p.mc])'))
        print('ano anterior',page.evaluate("intervaloDe('anoant')"))
    print('erros JS',erros)
    page.close()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--disable-background-networking'])
    print('Chromium',b.version)
    for empresa,prefixo,largura in [('good','/good-checkout-offline',1360),('girassol','/girassol-backup-offline',390),('ambtotal','/amb-checkout-offline',1360),('good','/good-checkout-offline',390),('girassol','/girassol-backup-offline',1360),('ambtotal','/amb-checkout-offline',390)]:
        for tipo in ['margens','analise']:
            rodar(b,empresa,prefixo,tipo,largura)
    b.close()
