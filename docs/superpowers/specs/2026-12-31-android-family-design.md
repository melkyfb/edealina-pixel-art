# Edealina Android — família

Objetivo: app Android instalável, a partir do mesmo artefato Blood/WASM do jogo web, com cinco personagens, cidade, sons e clima simulado, progresso solo e multiplayer privado sob controle de responsável. Não modificar a produção web nem introduzir anúncios, SDK de rastreamento, contas pessoais ou GPS.

## Abordagens

- TWA/PWA hospedada: simples, porém dependente de primeira carga da web e de mudanças externas; não oferece um limite nativo de permissão por sessão.
- WebView empacotada: escolhida; artefato autônomo e política nativa de rede, tela e permissões. Android usa somente a versão incorporada, sem carregamento remoto de código.
- Reescrever renderização e física: custo sem benefício necessário; manter Blood/WASM e Three.js.

## Design

Pacote proposto tech.melky.edealina, nome Edealina Pixel Art, API 36, Android 9+ (API 28). O shell Java entrega a página local por HTTPS sintético, sem servidor local. O domínio melky.tech pertence ao proprietário e é também a origem já autorizada pelo backend. Apenas a rota local exata é carregada como documento; somente o endpoint fixo de multiplayer pode sair pela rede e apenas após autorização parental. Sem navegação externa, GPS, cookies, recursos de terceiros, login, anúncios, backup ou telemetria. Clima manual e horário local; sem chamadas de clima automático, inclusive IP de criança.

A cada entrada online, responsável deve confirmar no diálogo nativo; PIN exclusivo do responsável, configurado após autenticação local do dispositivo, hash com sal local, limite de tentativas, autorização em memória. O aplicativo não verifica idade por si: o responsável deve configurar e manter o PIN privado. Bloquear no encerramento da sala, ao sair do app e após falha. Não permitir texto livre; apelidos sorteados e exibição de pseudônimos seguros para outros participantes. Mensagens fixas existentes. Código de sala por convite, sem descoberta pública. O backend atual continua exigindo token de sessão e aplica limites; nenhuma alteração de servidor necessária para esta edição.

A build deve incluir créditos e licenças de mapa e assets. APK debug apenas para teste; bundle release sem assinatura até configuração da chave de upload do proprietário; publicação depende de nova conta Play e revisão de políticas, privacidade, classificação, ficha técnica e teste real. Não prometer aprovação. Sem chave/credenciais no repositório.
