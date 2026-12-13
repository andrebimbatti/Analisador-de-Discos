"""Cria uma pasta de demonstração com ~258 GB de arquivos ESPARSOS (ocupam ~0 byte no disco).

Uso (Windows, NTFS):  python scripts/criar-pasta-demo.py D:\Exemplo
Serve para testar o app e tirar capturas sem expor arquivos reais.
"""
import os, sys, random, ctypes, msvcrt
random.seed(7)
root = sys.argv[1]
G = 1024**3; M = 1024**2; K = 1024
def f(path, size):
    p = os.path.join(root, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as h:
        hnd = msvcrt.get_osfhandle(h.fileno())
        ret = ctypes.c_ulong()
        if not ctypes.windll.kernel32.DeviceIoControl(ctypes.c_void_p(hnd), 0x900C4, None, 0, None, 0, ctypes.byref(ret), None):
            raise SystemExit('sparse falhou: ' + p)
        k = ctypes.windll.kernel32
        k.SetFilePointerEx.argtypes = [ctypes.c_void_p, ctypes.c_longlong, ctypes.c_void_p, ctypes.c_ulong]
        if not k.SetFilePointerEx(hnd, int(size), None, 0) or not k.SetEndOfFile(ctypes.c_void_p(hnd)):
            raise SystemExit('tamanho falhou: ' + p)
def many(folder, n, ext, lo, hi, prefix='arquivo'):
    for i in range(n): f(f"{folder}/{prefix}_{i+1:03d}{ext}", random.uniform(lo, hi))

for i, (n, s) in enumerate([("Viagem ao Litoral", 4.2), ("A Montanha", 6.8), ("Noite na Cidade", 3.1), ("O Último Verão", 9.4), ("Documentário Oceanos", 12.6)]):
    f(f"Vídeos/Filmes/{n}.mkv", s*G)
for t in range(1, 4):
    many(f"Vídeos/Séries/Série Exemplo/Temporada {t}", 8, ".mp4", 0.9*G, 1.6*G, "episodio")
many("Vídeos/Gravações de tela", 14, ".mp4", 120*M, 900*M, "gravacao")
for g, s in [("Aventura Espacial", 38), ("Corrida Turbo", 24), ("Reino Pixelado", 6), ("Estratégia Total", 15)]:
    many(f"Jogos/{g}/dados", 6, ".pak", s*G/8, s*G/5, "pacote")
    many(f"Jogos/{g}/bin", 20, ".dll", 2*M, 40*M, "lib")
f("Máquinas Virtuais/Linux Teste/disco.vdi", 22*G)
f("Máquinas Virtuais/Windows Laboratório/disco.vhdx", 41*G)
f("Downloads/ubuntu-24.04-desktop-amd64.iso", 5.9*G)
f("Downloads/instalador-editor-video.exe", 1.2*G)
many("Downloads", 18, ".zip", 20*M, 600*M, "pacote")
many("Downloads", 12, ".exe", 5*M, 300*M, "setup")
many("Downloads", 25, ".pdf", 200*K, 30*M, "documento")
for y in range(2019, 2026):
    many(f"Fotos/{y}", random.randint(60, 140), ".jpg", 2*M, 9*M, "IMG")
many("Fotos/2024/RAW", 80, ".cr3", 25*M, 32*M, "IMG")
many("Música/Álbuns", 120, ".flac", 20*M, 45*M, "faixa")
many("Documentos/Trabalho", 60, ".docx", 30*K, 3*M, "relatorio")
many("Documentos/Planilhas", 40, ".xlsx", 20*K, 8*M, "planilha")
many("Documentos/Backups", 4, ".7z", 1*G, 3*G, "backup")
for p in ["site-pessoal", "api-loja", "app-mobile"]:
    many(f"Projetos/{p}/node_modules/pacotes", 300, ".js", 1*K, 400*K, "mod")
    many(f"Projetos/{p}/src", 40, ".ts", 1*K, 30*K, "modulo")
    f(f"Projetos/{p}/.git/objects/pack/pack.pack", random.uniform(50*M, 600*M))
many("Temporários", 200, ".tmp", 100*K, 40*M, "temp")
many("Temporários/logs", 50, ".log", 10*K, 90*M, "app")
print("ok")
