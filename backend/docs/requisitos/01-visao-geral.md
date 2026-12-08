# Visão Geral do Sistema

## 1. Nome provisório

**BlindTrack** — Sistema de Gestão e Rastreabilidade de Blindagem Automotiva.

## 2. Problema

Empresas de blindagem controlam veículos que permanecem semanas na oficina, passando por
várias equipes (desmontagem, manta balística, vidros, remontagem, vistoria). Sem um sistema
central, a informação fica em planilhas, grupos de mensagens e papel. Isso causa:

- perda de rastreabilidade (quem fez o quê, quando);
- atrasos descobertos só na data da entrega;
- ocorrências (falta de peça, retrabalho) sem registro formal;
- documentos obrigatórios esquecidos na entrega;
- clientes ligando para saber do andamento do veículo.

## 3. Objetivo

Oferecer um sistema **administrativo e de rastreabilidade** que registre todo o ciclo de vida
de uma Ordem de Serviço (OS) de blindagem, da recepção do veículo até a entrega, com
histórico imutável, controle de prazos, ocorrências, documentos e um portal de consulta
para o cliente.

## 4. Escopo

### Dentro do escopo

| Área                    | Descrição                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| Painel administrativo   | Cadastro de clientes, veículos, usuários, OS, etapas, ocorrências e documentos (API + front web)   |
| Rastreabilidade         | Histórico de status e auditoria de alterações, ambos somente de inserção (_append-only_)           |
| Prazos                  | Previsão planejada × data real, detecção de atrasos, justificativa obrigatória para replanejamento |
| Portal do cliente       | Consulta somente leitura das próprias OS, com dados filtrados (API + front web)                    |
| Frontend web            | SPA React com painel e portal, tema claro/escuro e versão para impressão (pasta `frontend/`)       |
| Notificações por e-mail | Cliente avisado quando o status da OS muda; técnico avisado quando recebe uma etapa                |
| Contas                  | Senha provisória, bloqueio após senhas erradas, recuperação de senha por e-mail                    |
| Segurança               | JWT (cookie HttpOnly no front), perfis, autorização no backend, LGPD                               |
| Implantação             | Imagens Docker de produção, CI no GitHub Actions, backup e restauração do banco                    |

### Fora do escopo (nesta versão)

- Decisões técnicas de engenharia, certificação balística, inspeção ou conformidade legal.
  O sistema **registra** decisões tomadas por pessoas; ele **não decide**.
- Integração com o Exército (SFPC/SIGMA), Detran ou emissão fiscal.
- Financeiro (orçamentos, pagamentos).
- Notificações por WhatsApp/SMS e preferências de notificação por usuário (evolução futura;
  os avisos por e-mail já estão no escopo).

## 5. Atores

| Ator                 | Perfil        | Ambiente |
| -------------------- | ------------- | -------- |
| Administrador        | `ADMIN`       | Painel   |
| Gestor de produção   | `GESTOR`      | Painel   |
| Técnico de blindagem | `TECNICO`     | Painel   |
| Atendimento/recepção | `ATENDIMENTO` | Painel   |
| Cliente final        | `CLIENTE`     | Portal   |

## 6. Ciclo de vida resumido

```mermaid
flowchart LR
    A[Cliente e veículo cadastrados] --> B[OS aberta<br/>etapas geradas a partir do modelo]
    B --> C[Etapas executadas em sequência<br/>RECEPCAO → ... → INSPECAO_FINAL]
    C -->|ocorrência| D[Ocorrência registrada<br/>pode bloquear etapa e alterar previsão]
    D --> C
    C --> E[OS pronta para entrega<br/>documentos obrigatórios aprovados]
    E --> F[Etapa ENTREGA concluída<br/>OS ENTREGUE]
```
