<p align="center">
  <img src="docs/brand/banner.png" alt="Analisador de Disco: veja o que ocupa espaço no seu disco e libere espaço com segurança." width="100%">
</p>

<p align="center">
  <b>Descubra, de forma visual, o que está enchendo o seu disco.</b><br>
  Escolha uma unidade ou pasta, navegue pelos anéis ou blocos até achar o que pesa e mande para a Lixeira com um clique.
</p>

<p align="center">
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
git clone <url-deste-repositório>
cd <pasta-do-repositório>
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

## 🔒 Privacidade e segurança

- Tudo roda localmente. O app não acessa a internet e não tem telemetria.
- Nada é apagado sem confirmação, e o padrão é sempre a Lixeira.
- Pastas e arquivos essenciais do Windows são bloqueados mesmo que você tente excluí-los.
- Itens muito grandes podem não caber na Lixeira. Nesse caso o Windows pode apagá-los direto, e o app avisa no diálogo de confirmação.

## ⚠️ Limitações conhecidas

- Hardlinks (comuns em `C:\Windows\WinSxS`) são contados uma vez para cada link, então pastas do sistema podem parecer maiores do que são.
- O tamanho mostrado é o tamanho lógico dos arquivos, não o espaço alocado em disco (arquivos compactados ou esparsos aparecem com o tamanho cheio).

## 📄 Licença

[MIT](LICENSE)
