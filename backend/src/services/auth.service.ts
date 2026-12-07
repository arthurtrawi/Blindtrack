/**
 * Autenticação: login (com bloqueio por conta), emissão e verificação de JWT, troca de senha
 * e redefinição por e-mail ("esqueci a senha").
 */
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import type { ContextoRequisicao, UsuarioAutenticado } from '../types/auth.js';
import { BusinessRuleError, UnauthorizedError } from '../utils/app-error.js';
import { executarEmSegundoPlano } from '../utils/segundo-plano.js';
import type { AlterarSenhaInput, LoginInput, RedefinirSenhaInput } from '../validators/auth.schema.js';
import { registrarAuditoria, type OrigemAnonima } from './auditoria.service.js';
import { emailRedefinicaoSenha, emailSenhaRedefinida } from './email-modelos.js';
import { enviarEmail } from './email.service.js';

const JWT_ISSUER = 'blindtrack-api';
const JWT_AUDIENCE = 'blindtrack';
const JWT_ALGORITHM = 'HS256';
const MENSAGEM_CREDENCIAIS_INVALIDAS = 'E-mail ou senha inválidos';

const usuarioAutenticadoSelect = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  clienteId: true,
  deveTrocarSenha: true,
} as const;

export interface PayloadToken {
  sub: string;
  perfil: UsuarioAutenticado['perfil'];
  /** Instante de emissão (segundos Unix, claim "iat"). */
  emitidoEm: number;
}

export interface ResultadoLogin {
  token: string;
  tipo: 'Bearer';
  expiraEm: string;
  usuario: UsuarioAutenticado;
}

/**
 * Hash "falso" usado quando o e-mail não existe, para que a resposta demore o mesmo
 * tempo nos dois casos. Isso impede descobrir quais e-mails estão cadastrados pelo tempo.
 */
let hashFicticio: string | null = null;
async function obterHashFicticio(): Promise<string> {
  hashFicticio ??= await bcrypt.hash('senha-ficticia-para-tempo-constante', env.BCRYPT_SALT_ROUNDS);
  return hashFicticio;
}

export function gerarToken(usuario: Pick<UsuarioAutenticado, 'id' | 'perfil'>): {
  token: string;
  expiraEm: Date;
} {
  const payload: Pick<PayloadToken, 'perfil'> = { perfil: usuario.perfil };
  const token = jwt.sign(payload, env.JWT_SECRET, {
    subject: usuario.id,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    algorithm: JWT_ALGORITHM,
  });
  const { exp } = jwt.decode(token) as { exp: number };
  return { token, expiraEm: new Date(exp * 1000) };
}

/** Valida assinatura, algoritmo, emissor, público e expiração. */
export function verificarToken(token: string): PayloadToken {
  try {
    const decodificado = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM], // impede ataques de troca de algoritmo ("alg": "none")
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      typeof decodificado === 'string' ||
      typeof decodificado.sub !== 'string' ||
      typeof decodificado.iat !== 'number'
    ) {
      throw new UnauthorizedError('Token inválido');
    }
    return {
      sub: decodificado.sub,
      perfil: decodificado['perfil'] as PayloadToken['perfil'],
      emitidoEm: decodificado.iat,
    };
  } catch (erro) {
    if (erro instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Token expirado');
    }
    if (erro instanceof UnauthorizedError) throw erro;
    throw new UnauthorizedError('Token inválido');
  }
}

/**
 * Carrega o usuário do token. Retorna null se não existir ou estiver inativo.
 * Recusa tokens emitidos ANTES da última troca/redefinição de senha: um token roubado
 * deixa de valer assim que a senha muda (não espera as 8 h de expiração).
 */
export async function carregarUsuarioAutenticado(
  id: string,
  emitidoEmSegundos: number,
): Promise<UsuarioAutenticado | null> {
  const usuario = await prisma.usuario.findFirst({
    where: { id, ativo: true },
    select: { ...usuarioAutenticadoSelect, senhaAlteradaEm: true },
  });
  if (!usuario) return null;

  const { senhaAlteradaEm, ...autenticado } = usuario;
  // "iat" tem precisão de segundos: compara no mesmo grão para não recusar o token
  // emitido no login feito logo após a troca de senha.
  if (senhaAlteradaEm && emitidoEmSegundos < Math.floor(senhaAlteradaEm.getTime() / 1000)) {
    throw new UnauthorizedError('Sessão encerrada porque a senha foi alterada. Faça login novamente.');
  }
  return autenticado;
}

/**
 * Conta uma senha errada. Ao atingir LOGIN_BLOQUEIO_TENTATIVAS, bloqueia o login da conta
 * por LOGIN_BLOQUEIO_MINUTOS e zera o contador. Complementa o limite por IP: barra quem
 * tenta adivinhar a senha de UMA conta a partir de vários endereços.
 */
async function registrarFalhaDeLogin(usuarioId: string, origem: OrigemAnonima): Promise<void> {
  const { tentativasLoginFalhas } = await prisma.usuario.update({
    where: { id: usuarioId },
    data: { tentativasLoginFalhas: { increment: 1 } },
    select: { tentativasLoginFalhas: true },
  });
  if (tentativasLoginFalhas < env.LOGIN_BLOQUEIO_TENTATIVAS) return;

  const bloqueadoAte = new Date(Date.now() + env.LOGIN_BLOQUEIO_MINUTOS * 60_000);
  await prisma.$transaction(async (tx) => {
    // Condicional: com falhas simultâneas, só uma requisição efetiva (e audita) o bloqueio.
    const { count } = await tx.usuario.updateMany({
      where: { id: usuarioId, tentativasLoginFalhas: { gte: env.LOGIN_BLOQUEIO_TENTATIVAS } },
      data: { bloqueadoAte, tentativasLoginFalhas: 0 },
    });
    if (count === 0) return;
    await registrarAuditoria(tx, origem, {
      entidade: 'Usuario',
      entidadeId: usuarioId,
      acao: 'ATUALIZAR',
      depois: {
        bloqueadoAte,
        motivo: `${env.LOGIN_BLOQUEIO_TENTATIVAS} tentativas de login com senha incorreta`,
      },
    });
  });
}

/**
 * Login. Todas as recusas usam a MESMA mensagem e o mesmo status (e-mail inexistente, senha
 * errada, usuário inativo ou conta bloqueada): a resposta nunca revela se o e-mail existe
 * nem em que situação a conta está. A conta bloqueada recusa até a senha certa.
 */
export async function login(
  { email, senha }: LoginInput,
  origem: OrigemAnonima = {},
): Promise<ResultadoLogin> {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: {
      ...usuarioAutenticadoSelect,
      senhaHash: true,
      ativo: true,
      bloqueadoAte: true,
    },
  });

  // Compara sempre, mesmo sem usuário, para manter o tempo de resposta constante.
  const senhaConfere = await bcrypt.compare(senha, usuario?.senhaHash ?? (await obterHashFicticio()));

  if (!usuario || !usuario.ativo) {
    throw new UnauthorizedError(MENSAGEM_CREDENCIAIS_INVALIDAS);
  }
  if (usuario.bloqueadoAte && usuario.bloqueadoAte > new Date()) {
    // Não conta como nova falha: o bloqueio não se prolonga a cada tentativa.
    throw new UnauthorizedError(MENSAGEM_CREDENCIAIS_INVALIDAS);
  }
  if (!senhaConfere) {
    await registrarFalhaDeLogin(usuario.id, origem);
    throw new UnauthorizedError(MENSAGEM_CREDENCIAIS_INVALIDAS);
  }

  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { ultimoLoginEm: new Date(), tentativasLoginFalhas: 0, bloqueadoAte: null },
  });

  const { senhaHash: _senhaHash, ativo: _ativo, bloqueadoAte: _bloqueadoAte, ...dadosUsuario } = usuario;
  const { token, expiraEm } = gerarToken(dadosUsuario);
  return { token, tipo: 'Bearer', expiraEm: expiraEm.toISOString(), usuario: dadosUsuario };
}

/**
 * Troca a própria senha e libera a conta de senha provisória. Revoga todos os tokens
 * emitidos antes (inclusive o atual); quem chama emite um novo para manter esta sessão.
 */
export async function alterarPropriaSenha(ctx: ContextoRequisicao, dados: AlterarSenhaInput): Promise<void> {
  const usuario = await prisma.usuario.findUniqueOrThrow({
    where: { id: ctx.usuario.id },
    select: { senhaHash: true },
  });

  if (!(await bcrypt.compare(dados.senhaAtual, usuario.senhaHash))) {
    throw new BusinessRuleError('Senha atual incorreta', 'SENHA_ATUAL_INCORRETA');
  }

  const novoHash = await bcrypt.hash(dados.novaSenha, env.BCRYPT_SALT_ROUNDS);
  await prisma.$transaction(async (tx) => {
    await tx.usuario.update({
      where: { id: ctx.usuario.id },
      data: { senhaHash: novoHash, senhaAlteradaEm: new Date(), deveTrocarSenha: false },
    });
    await registrarAuditoria(tx, ctx, {
      entidade: 'Usuario',
      entidadeId: ctx.usuario.id,
      acao: 'ATUALIZAR',
      depois: {
        senhaAlterada: true,
        ...(ctx.usuario.deveTrocarSenha && { senhaProvisoriaSubstituida: true }),
      },
    });
  });
}

// -------------------------------------------------------------------------------------------
// "Esqueci a senha"
// -------------------------------------------------------------------------------------------

/** Pedidos aceitos por conta em uma hora: impede usar o sistema para lotar a caixa de alguém. */
const PEDIDOS_REDEFINICAO_POR_HORA = 3;
const MENSAGEM_LINK_INVALIDO = 'Este link de redefinição é inválido ou expirou. Peça um novo.';

const hashDoToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/**
 * Pede a redefinição de senha. É SILENCIOSO de propósito: e-mail inexistente, conta inativa
 * ou excesso de pedidos não geram erro, e o controller responde igual em todos os casos
 * (antes de esta função terminar), para não revelar quais e-mails estão cadastrados.
 *
 * O token (256 bits aleatórios) vai só no e-mail; o banco guarda o SHA-256. O link leva o
 * token no fragmento (#), que o navegador não envia ao servidor: não aparece em logs de
 * acesso nem no cabeçalho Referer.
 */
export async function solicitarRedefinicaoSenha(email: string, origem: OrigemAnonima = {}): Promise<void> {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, nome: true, email: true, ativo: true },
  });
  if (!usuario?.ativo) return;

  const umaHoraAtras = new Date(Date.now() - 60 * 60_000);
  const pedidosRecentes = await prisma.tokenRedefinicaoSenha.count({
    where: { usuarioId: usuario.id, createdAt: { gte: umaHoraAtras } },
  });
  if (pedidosRecentes >= PEDIDOS_REDEFINICAO_POR_HORA) return;

  const token = randomBytes(32).toString('base64url');
  const agora = new Date();
  await prisma.$transaction([
    // Só o link mais recente vale: os anteriores ainda não usados expiram agora.
    prisma.tokenRedefinicaoSenha.updateMany({
      where: { usuarioId: usuario.id, usadoEm: null, expiraEm: { gt: agora } },
      data: { expiraEm: agora },
    }),
    prisma.tokenRedefinicaoSenha.create({
      data: {
        usuarioId: usuario.id,
        tokenHash: hashDoToken(token),
        expiraEm: new Date(agora.getTime() + env.REDEFINICAO_SENHA_MINUTOS * 60_000),
        ip: origem.ip ?? null,
      },
    }),
  ]);

  const link = new URL('/redefinir-senha', env.APP_URL);
  link.hash = `token=${token}`;
  await enviarEmail(
    emailRedefinicaoSenha({
      para: usuario.email,
      nome: usuario.nome,
      link: link.toString(),
      minutos: env.REDEFINICAO_SENHA_MINUTOS,
    }),
  );
}

/**
 * Redefine a senha com o token recebido por e-mail. O token vale uma vez: é consumido de
 * forma atômica (duas requisições simultâneas com o mesmo link → só uma passa).
 * Quem prova ter acesso ao e-mail também tem a conta desbloqueada e a senha provisória
 * resolvida. Todas as sessões abertas caem, e o dono da conta recebe um aviso por e-mail.
 */
export async function redefinirSenha(
  { token, novaSenha }: RedefinirSenhaInput,
  origem: OrigemAnonima = {},
): Promise<void> {
  const registro = await prisma.tokenRedefinicaoSenha.findUnique({
    where: { tokenHash: hashDoToken(token) },
    select: {
      id: true,
      expiraEm: true,
      usadoEm: true,
      usuario: { select: { id: true, nome: true, email: true, ativo: true } },
    },
  });
  if (!registro || registro.usadoEm || registro.expiraEm <= new Date() || !registro.usuario.ativo) {
    throw new BusinessRuleError(MENSAGEM_LINK_INVALIDO, 'LINK_REDEFINICAO_INVALIDO');
  }

  const { usuario } = registro;
  const novoHash = await bcrypt.hash(novaSenha, env.BCRYPT_SALT_ROUNDS);
  const agora = new Date();

  await prisma.$transaction(async (tx) => {
    const consumido = await tx.tokenRedefinicaoSenha.updateMany({
      where: { id: registro.id, usadoEm: null, expiraEm: { gt: agora } },
      data: { usadoEm: agora },
    });
    if (consumido.count === 0) {
      throw new BusinessRuleError(MENSAGEM_LINK_INVALIDO, 'LINK_REDEFINICAO_INVALIDO');
    }
    // Outros links ainda pendentes deixam de valer.
    await tx.tokenRedefinicaoSenha.updateMany({
      where: { usuarioId: usuario.id, usadoEm: null },
      data: { usadoEm: agora },
    });
    await tx.usuario.update({
      where: { id: usuario.id },
      data: {
        senhaHash: novoHash,
        senhaAlteradaEm: agora,
        deveTrocarSenha: false,
        tentativasLoginFalhas: 0,
        bloqueadoAte: null,
      },
    });
    await registrarAuditoria(tx, origem, {
      entidade: 'Usuario',
      entidadeId: usuario.id,
      acao: 'ATUALIZAR',
      depois: { senhaRedefinidaPorEmail: true },
    });
  });

  executarEmSegundoPlano('aviso de senha redefinida', () =>
    enviarEmail(emailSenhaRedefinida({ para: usuario.email, nome: usuario.nome, quando: agora })),
  );
}
