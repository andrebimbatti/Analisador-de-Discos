<p align="center">
  <img src="docs/brand/banner.png" alt="Analisador de Disco: veja o que ocupa espaço no seu disco e libere espaço com segurança." width="100%">
</p>

<p align="center">
  <b>Descubra, de forma visual, o que está enchendo o seu disco.</b><br>
  Escolha uma unidade ou pasta, navegue pelos anéis ou blocos até achar o que pesa e mande para a Lixeira com um clique.
</p>

<p align="center">
  <a href="https://github.com/andrebimbatti/Analisador-de-Discos/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/andrebimbatti/Analisador-de-Discos/ci.yml?branch=main&style=flat-square&label=testes"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-3BA6FF?style=flat-square&logo=windows&logoColor=white">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-22D3B6?style=flat-square&logo=tauri&logoColor=white">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-varredura%20paralela-FF7A59?style=flat-square&logo=rust&logoColor=white">
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-3a3459?style=flat-square">
</p>

---

<p align="center">
  <img src="docs/screenshots/sunburst.png" alt="Visão sunburst de uma pasta de 258 GB com a lista ordenada por tamanho ao lado" width="100%">
</p>

## ✨ Recursos

- **Dois jeitos de ver**: **Sunburst** (anéis, cada anel é um nível de pasta) ou **Treemap** (blocos proporcionais ao tamanho). Alterne com um clique; a escolha fica salva.
- **Navegação direta**: clique num anel, bloco ou linha para entrar na pasta. Volte pelo caminho no topo, pelo centro do sunburst ou com `Backspace`.
- **Lista ao lado**: nome, tamanho, % da pasta e número de arquivos, ordenável por nome, tamanho ou número de arquivos.
- **Maiores arquivos**: os 300 maiores arquivos da pasta atual e das subpastas, com o caminho de cada um.
- **Por tipo**: quanto ocupam vídeos, imagens, máquinas virtuais, instaladores, compactados, temporários e cada extensão.
- **Excluir com segurança**:
  - por padrão vai para a **Lixeira** (dá para recuperar);
  - **Excluir permanentemente** (`Shift+Del`) exige marcar uma confirmação;
  - Windows, Program Files, ProgramData, a raiz das unidades, `pagefile.sys` e outras pastas do sistema são **bloqueados**.
- **Seleção múltipla**: marque vários itens e veja o total antes de excluir.
- **Botão direito**: mostrar no Explorer, abrir o arquivo, copiar o caminho, atualizar a pasta ou excluir.
- **Rápido**: a varredura roda em paralelo em Rust. Links simbólicos e junções não são seguidos, então nada é contado em dobro.
- **Pastas sem acesso**: o app mostra quantas pastas não conseguiu ler e oferece reabrir como administrador.
- **Leve e portátil**: um único `.exe` de ~5 MB, sem instalação obrigatória e sem conexão com a internet.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/treemap.png" alt="Treemap com duas pastas selecionadas e a barra de exclusão"></td>
    <td width="50%"><img src="docs/screenshots/maiores-arquivos.png" alt="Aba Maiores arquivos"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/por-tipo.png" alt="Aba Por tipo, com categorias e extensões"></td>
    <td width="50%"><img src="docs/screenshots/inicio.png" alt="Tela inicial com as unidades do PC"></td>
  </tr>
</table>

## 🚀 Instalação

Baixe a versão mais recente na página de [**Releases**](../../releases/latest):

- **`Analisador.de.Disco.exe`**: versão portátil, é só abrir.
- **`Analisador.de.Disco_x.y.z_x64-setup.exe`**: instalador, cria atalho no Menu Iniciar.

Precisa do Windows 10 ou 11 com o **WebView2** (já vem no Windows 11 e nas versões atualizadas do Windows 10).

> O executável não é assinado digitalmente, então o Windows SmartScreen pode avisar na primeira vez. Clique em **Mais informações → Executar assim mesmo**.

### Abrir uma pasta direto

Passe o caminho na linha de comando para pular a tela inicial:

```powershell
& "Analisador de Disco.exe" "D:\Downloads"
```

## ⌨️ Atalhos

| Tecla | Ação |
| --- | --- |
| Clique / duplo clique | Entrar na pasta |
| `Backspace` ou `Alt+←` | Voltar para a pasta acima |
| `Del` | Mover a seleção para a Lixeira |
| `Shift+Del` | Excluir a seleção permanentemente |
| `Esc` | Limpar a seleção |
| Botão direito | Mais opções do item |

## 🛠️ Compilar a partir do código

**Você vai precisar de:** [Node.js](https://nodejs.org/) 20+, [Rust](https://rustup.rs/) (toolchain MSVC) e o **Visual Studio Build Tools** com "Desenvolvimento para desktop com C++".

```powershell
git clone https://github.com/andrebimbatti/Analisador-de-Discos.git
cd Analisador-de-Discos
npm install
npm run tauri dev      # abre em modo de desenvolvimento
npm run tauri build    # gera o .exe e o instalador
```

O build fica em `src-tauri\target\release\analisador-disco.exe`, e o instalador em `src-tauri\target\release\bundle\nsis\`.

Testes do backend:

```powershell
cd src-tauri
cargo test
```

## 🧱 Por dentro

```
src-tauri/src/
├── lib.rs        comandos chamados pela interface e eventos de progresso
├── scanner.rs    varredura paralela (rayon), sem seguir links/junções
├── tree.rs       árvore em memória (arena), visão em 3 níveis, maiores arquivos e tipos
├── delete.rs     Lixeira / exclusão permanente e lista de caminhos protegidos
└── drives.rs     unidades, rótulos e espaço livre
src/
├── explorer.ts   tela principal: caminho, lista, abas, seleção e exclusão
├── charts/       sunburst e treemap (D3)
├── home.ts       tela inicial com as unidades
└── scan.ts       progresso da varredura
scripts/          pasta de demonstração (arquivos esparsos) e captura de janela
docs/             banner e capturas de tela
```

- **Backend:** Rust + [Tauri 2](https://tauri.app/). A árvore fica inteira no Rust; a interface recebe só os 3 níveis visíveis, com os itens pequenos agrupados. Assim discos com milhões de arquivos continuam leves.
- **Interface:** TypeScript + [D3](https://d3js.org/), sem framework, empacotada com Vite (funciona offline).

Para gerar uma pasta de testes com ~258 GB de arquivos esparsos, que quase não ocupam espaço de verdade (foi assim que as capturas acima foram feitas):

```powershell
python scripts\criar-pasta-demo.py D:\Exemplo
```

## 🧭 Decisões técnicas

| Decisão | Por quê |
| --- | --- |
| **Tauri em vez de Electron ou app web** | Usa o WebView2 que já vem no Windows: o `.exe` tem ~5 MB em vez de ~100 MB e abre como um programa normal, fácil de passar para outra pessoa. A alternativa (servidor Node + navegador) exigiria Node instalado e varreria mais devagar. |
| **Varredura em Rust com `rayon`** | Ler centenas de milhares de pastas é limitado por E/S; percorrer subpastas em paralelo num pool dedicado deixou a leitura de um disco de 142 GB (268 mil arquivos) em ~40 s mesmo no build de desenvolvimento. |
| **Árvore em arena no Rust, interface recebe só 3 níveis** | Um disco inteiro tem milhões de nós; mandar tudo para o JavaScript travaria a janela. A árvore vive num `Vec<Node>` com ids `u32`, e cada navegação pede só a fatia visível, com os itens minúsculos agrupados em "N itens menores". |
| **Não seguir links e não sair do volume** | Junções e links fariam o mesmo conteúdo ser contado duas vezes, ou até causariam loops. Pastas com *reparse point* têm o volume real conferido (`GetFileInformationByHandle`) e são ignoradas se estiverem em outro disco. Essa regra nasceu de um bug real: numa análise do C:, pastas de outro disco entraram na soma (veja abaixo). |
| **Lixeira como padrão e lista de caminhos protegidos** | Um analisador de disco convida a apagar coisas grandes, e o erro custa caro. A exclusão permanente exige `Shift+Del` e uma confirmação marcada. Raiz das unidades, Windows, Program Files, ProgramData e arquivos como `pagefile.sys` são bloqueados no backend, não só na interface. |
| **Excluir não refaz a varredura** | Depois de excluir, o nó sai da árvore e os tamanhos são recalculados só no caminho até a raiz. A tela atualiza na hora, sem reler o disco. |
| **Tamanho lógico, não alocado** | É o mesmo número que o Explorer mostra em "Tamanho", então os resultados podem ser comparados. O custo está nas limitações abaixo. |
| **D3 sem framework de UI** | São poucas telas; o trabalho pesado são os gráficos. D3 faz o layout de sunburst e treemap, e o resto é TypeScript puro. |
| **Capturas feitas com arquivos esparsos** | Uma pasta de demonstração com 258 GB lógicos que ocupa ~0 byte (`scripts/criar-pasta-demo.py`) deixa testar e documentar sem expor arquivos reais. |

## 🔒 Privacidade e segurança

- Tudo roda localmente. O app não acessa a internet e não tem telemetria.
- Nada é apagado sem confirmação, e o padrão é sempre a Lixeira.
- Pastas e arquivos essenciais do Windows são bloqueados mesmo que você tente excluí-los.
- Itens muito grandes podem não caber na Lixeira. Nesse caso o Windows pode apagá-los direto, e o app avisa no diálogo de confirmação.

## ⚠️ Limitações conhecidas

- Hardlinks (comuns em `C:\Windows\WinSxS`) são contados uma vez para cada link, então pastas do sistema podem parecer maiores do que são.
- O tamanho mostrado é o tamanho lógico dos arquivos, não o espaço alocado em disco (arquivos compactados ou esparsos aparecem com o tamanho cheio).

## 🤝 Como foi desenvolvido

**O problema:** eu queria apontar para um disco e *ver*, de um jeito moderno, o que estava ocupando espaço, navegar pelas pastas e apagar ali mesmo o que não precisasse mais, com segurança.

**Meu papel:**
- **Requisitos e produto**: defini o que o app precisava fazer (ler qualquer unidade ou pasta, ser visual, permitir navegar e excluir) e escolhi o formato (`.exe` nativo em vez de app web), a política de exclusão (Lixeira por padrão, permanente só com confirmação) e a visualização. Antes de decidir, pedi protótipos dos dois gráficos e fiquei com os dois, alternáveis.
- **Arquitetura**: revisei e aprovei o plano técnico (Tauri + Rust, árvore no backend, envio só da parte visível) antes de qualquer código.
- **Testes de verdade**: usei o app nos meus próprios discos e conferi os números com o Windows.
- **Correções**: analisando o C: (223 GB), o app mostrou 480 GB porque somou pastas de outro disco. Reportei o problema, ele foi investigado (junções, pontos de montagem, pastas de nuvem), a varredura passou a conferir o volume real de cada pasta especial e entraram testes automáticos para isso.

**Implementado com auxílio do [Claude Code](https://claude.com/claude-code).** A IA escreveu a maior parte do código a partir das minhas especificações. A coautoria aparece no histórico de commits. Cada mudança passou por testes automáticos (`cargo test`, verificação de tipos do TypeScript, também no CI) e por uso real antes de entrar.

## 📄 Licença

[MIT](LICENSE)
