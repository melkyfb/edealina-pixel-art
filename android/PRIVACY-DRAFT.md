# Política de privacidade · Edealina Pixel Art (rascunho para revisão)

O jogo Android foi pensado para famílias. A aventura solo funciona sem cadastro, sem GPS, sem publicidade e sem conexão obrigatória. O progresso contém apenas coordenadas virtuais do jogo, veículo e preferências; fica no armazenamento local do app e pode ser apagado desinstalando-o ou limpando seus dados.

## Controle parental e salas privadas

O jogo online é opcional, por código de sala compartilhado com pessoas de confiança. O responsável autoriza cada entrada usando um PIN local, armazenado com hash e sal e nunca transmitido. Não são solicitados contatos, e-mail, telefone, câmera ou microfone. Na função online, o serviço de multiplayer recebe o apelido fictício, a posição e orientação virtuais, personagem, mensagens prontas e credenciais temporárias de sessão. O endereço IP é necessário tecnicamente para comunicação e um hash com chave é usado para limitar criação/entrada em salas. A aplicação Android não oferece chat livre ou divulgação pública de salas.

A infraestrutura usa Vercel e Upstash Redis para oferecer salas temporárias. Presença e mensagens deixam de aparecer após aproximadamente 25 segundos, e a sala expira em 90 segundos após a última alteração. Isso não significa exclusão instantânea de todos os registros operacionais: o prazo real dos logs dos fornecedores e sua política de tratamento precisam ser confirmados antes da publicação.

A instalação Android não usa os serviços de GPS ou clima ao vivo do site web; as duas versões têm políticas de funcionamento distintas. Não usamos SDKs de anúncios nem rastreamento publicitário.

## Contato e direitos

Antes de publicar, confirmar nome do responsável pelo tratamento, endereço eletrônico público de suporte/privacidade, processamento e retenção efetivos pelos fornecedores, canais de atendimento e revisão das obrigações aplicáveis à proteção de crianças. Este rascunho não é o documento final da loja.
