import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { cleanErrorMessage } from './opencode.js';

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 16 * 1024 * 1024;
const GIT_TIMEOUT_MS = 120_000;
const MAIN_BRANCH_FALLBACK = 'main';

// Identidad y opciones para los commits que crea la propia oficina. Así no
// depende de la configuración global de git del usuario ni lanza hooks
// interactivos (los worktrees no tienen node_modules para husky, etc.).
const COMMIT_IDENTITY = [
  '-c',
  'user.name=Mi Oficina',
  '-c',
  'user.email=oficina@localhost',
  '-c',
  'commit.gpgsign=false',
  '-c',
  'core.hooksPath=/dev/null',
];

export class WorktreeError extends Error {
  constructor(message, code = 'WORKTREE_ERROR') {
    super(message);
    this.name = 'WorktreeError';
    this.code = code;
  }
}

function gitEnv() {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    GIT_MERGE_AUTOEDIT: 'no',
    LC_ALL: 'C',
  };
}

function realpathOrResolve(dir) {
  try {
    return fs.realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
}

function stamp() {
  return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
}

/**
 * Gestiona el repositorio principal del proyecto y una copia de trabajo
 * (git worktree) por agente.
 *
 * - El proyecto principal vive en `workspaceDir`. Si todavía no es un
 *   repositorio git, se inicializa ahí mismo con un commit inicial.
 * - Cada agente tiene su worktree en `dataDir/worktrees/<agente>` sobre la
 *   rama `oficina/<agente>`. Antes de cada tarea su copia se pone al día con
 *   la rama principal.
 * - Al terminar una tarea, los cambios se confirman en la rama del agente y
 *   se integran en la rama principal de uno en uno (las llamadas a integrate
 *   se serializan en Office; aquí además se serializan todas las operaciones
 *   git para evitar carreras entre worktrees).
 */
export class AgentWorktrees {
  constructor({ workspaceDir, dataDir, logger = console, gitBin = 'git' }) {
    if (!workspaceDir || !dataDir) throw new Error('AgentWorktrees necesita workspaceDir y dataDir.');
    this.workspaceDir = path.resolve(workspaceDir);
    this.dataDir = path.resolve(dataDir);
    this.worktreesDir = path.join(this.dataDir, 'worktrees');
    this.logger = logger;
    this.gitBin = gitBin;
    this.readyPromise = null;
    this.mainBranch = null;
    this._chain = Promise.resolve();
  }

  worktreePath(agentId) {
    return path.join(this.worktreesDir, agentId);
  }

  branchName(agentId) {
    return `oficina/${agentId}`;
  }

  /** Serializa las operaciones git de la oficina (una cada vez). */
  _serialize(fn) {
    const run = this._chain.then(fn, fn);
    this._chain = run.catch(() => {});
    return run;
  }

  async _run(args, { cwd = this.workspaceDir, allowFail = false } = {}) {
    try {
      const { stdout, stderr } = await execFileAsync(this.gitBin, args, {
        cwd,
        env: gitEnv(),
        maxBuffer: MAX_BUFFER,
        timeout: GIT_TIMEOUT_MS,
        windowsHide: true,
      });
      return { ok: true, stdout: String(stdout || ''), stderr: String(stderr || ''), code: 0 };
    } catch (err) {
      if (err?.code === 'ENOENT') {
        throw new WorktreeError(
          'No se encontró el comando «git». Instálalo (por ejemplo: apt install git) para que cada agente trabaje en su propia copia.',
          'GIT_NOT_FOUND',
        );
      }
      const stdout = String(err?.stdout || '');
      const stderr = String(err?.stderr || '');
      const code = typeof err?.code === 'number' ? err.code : 1;
      if (allowFail) return { ok: false, stdout, stderr, code };
      const detail = cleanErrorMessage(stderr || stdout || err?.message, 'error desconocido de git.');
      throw new WorktreeError(`Git no pudo completar la operación (${args[0]}): ${detail}`, 'GIT_FAILED');
    }
  }

  _ensureReady() {
    if (!this.readyPromise) {
      this.readyPromise = this._init().catch((err) => {
        this.readyPromise = null;
        throw err;
      });
    }
    return this.readyPromise;
  }

  async _init() {
    fs.mkdirSync(this.workspaceDir, { recursive: true });
    await this._run(['--version']);

    // ¿La carpeta del proyecto es la raíz de su propio repositorio? Si está
    // dentro de otro repo (por ejemplo, el repo de Mi Oficina), inicializamos
    // un repositorio propio dentro de workspace para no tocar el de fuera.
    let isOwnRepo = false;
    let inside = await this._run(['rev-parse', '--is-inside-work-tree'], { allowFail: true });
    if (inside.ok && inside.stdout.trim() === 'true') {
      const top = await this._run(['rev-parse', '--show-toplevel'], { allowFail: true });
      if (top.ok && realpathOrResolve(top.stdout.trim()) === realpathOrResolve(this.workspaceDir)) {
        isOwnRepo = true;
      }
    }

    if (!isOwnRepo) {
      await this._run(['init'], { cwd: this.workspaceDir });
      await this._run(['symbolic-ref', 'HEAD', `refs/heads/${MAIN_BRANCH_FALLBACK}`], { cwd: this.workspaceDir });
      this.logger?.info?.(
        `[oficina] El proyecto de ${this.workspaceDir} no era un repositorio git; se inicializó uno nuevo.`,
      );
    }

    const head = await this._run(['rev-parse', '--verify', 'HEAD'], { allowFail: true });
    if (!head.ok) {
      // Repositorio recién creado o sin commits: dejamos un punto de partida.
      await this._run(['add', '-A'], { cwd: this.workspaceDir });
      await this._run([...COMMIT_IDENTITY, 'commit', '--allow-empty', '-m', 'Estado inicial del proyecto'], {
        cwd: this.workspaceDir,
      });
    }

    const branch = await this._run(['symbolic-ref', '--quiet', '--short', 'HEAD'], { allowFail: true });
    if (!branch.ok || !branch.stdout.trim()) {
      throw new WorktreeError(
        'El proyecto principal no está en ninguna rama (HEAD separado). Cambia a una rama, por ejemplo main, antes de usar la oficina.',
        'DETACHED_HEAD',
      );
    }
    this.mainBranch = branch.stdout.trim();

    await this._ensureDirs();
    await this._run(['worktree', 'prune'], { allowFail: true });
    return this;
  }

  async _ensureDirs() {
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(this.worktreesDir, { recursive: true, mode: 0o700 });
  }

  /** ¿Existe la rama local indicada? */
  async _branchExists(branch) {
    const result = await this._run(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { allowFail: true });
    return result.ok;
  }

  /** Lista de worktrees registrados: [{ path, branch }] (branch sin refs/heads/). */
  async _listWorktrees() {
    const result = await this._run(['worktree', 'list', '--porcelain']);
    const entries = [];
    let current = null;
    for (const rawLine of result.stdout.split('\n')) {
      const line = rawLine.trimEnd();
      if (line.startsWith('worktree ')) {
        if (current) entries.push(current);
        current = { path: line.slice('worktree '.length), branch: null };
      } else if (line.startsWith('branch ') && current) {
        current.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '');
      }
    }
    if (current) entries.push(current);
    return entries;
  }

  async _ensureWorktree(agentId) {
    const branch = this.branchName(agentId);
    const wtPath = this.worktreePath(agentId);

    // Camino rápido: la copia ya existe, es un worktree sano en su rama.
    if (fs.existsSync(wtPath)) {
      const check = await this._run(['rev-parse', '--show-toplevel', '--abbrev-ref', 'HEAD'], {
        cwd: wtPath,
        allowFail: true,
      });
      if (check.ok) {
        const [top, current] = check.stdout
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        if (current === branch && top && realpathOrResolve(top) === realpathOrResolve(wtPath)) {
          return wtPath;
        }
      }
    }

    await this._run(['worktree', 'prune'], { allowFail: true });

    const entries = await this._listWorktrees();
    const existing = entries.find((entry) => entry.branch === branch);
    if (existing) {
      const samePath = realpathOrResolve(existing.path) === realpathOrResolve(wtPath);
      let healthy = false;
      if (samePath && fs.existsSync(wtPath)) {
        const check = await this._run(['rev-parse', '--is-inside-work-tree'], { cwd: wtPath, allowFail: true });
        healthy = check.ok && check.stdout.trim() === 'true';
      }
      if (healthy) return wtPath;

      if (!samePath) {
        // El worktree registrado está en otra ruta (por ejemplo, se movió dataDir).
        await this._run(['worktree', 'remove', '--force', existing.path], { allowFail: true });
      } else {
        await this._run(['worktree', 'prune'], { allowFail: true });
      }
      if (fs.existsSync(wtPath)) fs.rmSync(wtPath, { recursive: true, force: true });
    } else if (fs.existsSync(wtPath)) {
      // Carpeta huérfana dentro de nuestra zona de datos.
      fs.rmSync(wtPath, { recursive: true, force: true });
    }

    const branchExists = await this._branchExists(branch);
    if (branchExists) {
      await this._run(['worktree', 'add', wtPath, branch]);
    } else {
      await this._run(['worktree', 'add', '-b', branch, wtPath, this.mainBranch]);
    }
    return wtPath;
  }

  /** Crea una rama de respaldo si la rama del agente tiene commits sin integrar. */
  async _backupIfAhead(agentId, { quiet = false } = {}) {
    const branch = this.branchName(agentId);
    const ahead = await this._run(['rev-list', '--count', `${this.mainBranch}..${branch}`], {
      cwd: this.workspaceDir,
      allowFail: true,
    });
    if (!ahead.ok || Number(ahead.stdout.trim()) <= 0) return null;
    const backup = `oficina/respaldo-${agentId}-${stamp()}-${Math.floor(Math.random() * 0xffff)
      .toString(16)
      .padStart(4, '0')}`;
    const created = await this._run(['branch', backup, branch], { cwd: this.workspaceDir, allowFail: true });
    if (!created.ok) return null;
    if (!quiet) {
      this.logger?.warn?.(`[oficina] Había cambios sin integrar de ${agentId}; se guardaron en la rama ${backup}.`);
    }
    return backup;
  }

  /** Ruta del directorio git interno de un worktree (leyendo su archivo .git). */
  _worktreeGitDir(wtPath) {
    const dotGit = path.join(wtPath, '.git');
    try {
      const stat = fs.statSync(dotGit);
      if (stat.isDirectory()) return dotGit;
      const content = fs.readFileSync(dotGit, 'utf8');
      const match = /^gitdir:\s*(.+)\s*$/m.exec(content);
      if (!match) return null;
      return path.resolve(wtPath, match[1].trim());
    } catch {
      return null;
    }
  }

  async _resetWorktree(wtPath) {
    const hardReset = async () => {
      await this._run(['reset', '--hard', this.mainBranch], { cwd: wtPath });
      await this._run(['clean', '-fdx'], { cwd: wtPath });
    };

    try {
      // `reset --hard` ya descarta cambios y aborta un merge a medias.
      await hardReset();
    } catch (firstError) {
      // Si había otra operación a medias (rebase, cherry-pick...), la abortamos.
      for (const [command, sub] of [
        ['merge', '--abort'],
        ['rebase', '--abort'],
        ['cherry-pick', '--abort'],
      ]) {
        await this._run([command, sub], { cwd: wtPath, allowFail: true });
      }
      try {
        await hardReset();
      } catch (secondError) {
        throw secondError || firstError;
      }
    }

    // Restos de rebase/cherry-pick que `reset --hard` no borra por sí solo.
    const gitDir = this._worktreeGitDir(wtPath);
    if (!gitDir) return;
    const has = (...names) => names.some((name) => fs.existsSync(path.join(gitDir, name)));
    if (has('rebase-merge', 'rebase-apply')) {
      await this._run(['rebase', '--quit'], { cwd: wtPath, allowFail: true });
      await hardReset();
    }
    if (has('CHERRY_PICK_HEAD', 'REVERT_HEAD', 'sequencer')) {
      await this._run(['cherry-pick', '--quit'], { cwd: wtPath, allowFail: true });
      await hardReset();
    }
  }

  /**
   * Prepara la copia del agente para una tarea nueva: la crea si hace falta,
   * guarda como respaldo cualquier commit sin integrar y la deja limpia en el
   * último estado de la rama principal.
   */
  prepare(agentId) {
    return this._serialize(async () => {
      await this._ensureReady();
      const wtPath = await this._ensureWorktree(agentId);
      const backup = await this._backupIfAhead(agentId);
      await this._resetWorktree(wtPath);
      const head = await this._run(['rev-parse', 'HEAD'], { cwd: wtPath });
      return {
        path: wtPath,
        branch: this.branchName(agentId),
        base: head.stdout.trim(),
        backup,
      };
    });
  }

  /**
   * Deshace la copia de un agente tras una tarea cancelada o fallida.
   * Los cambios a medias no se integran nunca.
   */
  discard(agentId) {
    return this._serialize(async () => {
      if (!this.readyPromise) return;
      const wtPath = this.worktreePath(agentId);
      if (!fs.existsSync(wtPath)) return;
      await this._backupIfAhead(agentId, { quiet: true });
      await this._resetWorktree(wtPath);
    });
  }

  /**
   * Confirma los cambios que dejó el agente en su worktree (si los hay) y
   * devuelve cuántos archivos cambiaron respecto a la rama principal.
   */
  collect(agentId, { message = 'Cambios del agente' } = {}) {
    return this._serialize(async () => {
      await this._ensureReady();
      const wtPath = await this._ensureWorktree(agentId);
      const branch = this.branchName(agentId);

      const status = await this._run(['status', '--porcelain'], { cwd: wtPath });
      if (status.stdout.trim()) {
        await this._run(['add', '-A'], { cwd: wtPath });
        const diff = await this._run(['diff', '--cached', '--quiet'], { cwd: wtPath, allowFail: true });
        if (!diff.ok) {
          try {
            await this._run([...COMMIT_IDENTITY, 'commit', '-m', message], { cwd: wtPath });
          } catch (err) {
            throw new WorktreeError(
              `No se pudieron guardar los cambios de ${agentId} en su copia: ${cleanErrorMessage(err?.message, 'error de git')}`,
              'COMMIT_FAILED',
            );
          }
        }
      }

      const head = await this._run(['rev-parse', 'HEAD'], { cwd: wtPath });
      const ahead = await this._run(['rev-list', '--count', `${this.mainBranch}..${branch}`], {
        cwd: this.workspaceDir,
      });
      const commits = Number(ahead.stdout.trim()) || 0;
      let files = [];
      if (commits > 0) {
        const diff = await this._run(['diff', '--name-only', `${this.mainBranch}...${branch}`], {
          cwd: this.workspaceDir,
        });
        files = diff.stdout
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
      }
      return { changed: commits > 0, commits, head: head.stdout.trim(), files };
    });
  }

  /**
   * Junta la rama del agente en la rama principal. Se llama de uno en uno
   * (Office encadena las integraciones y esta clase también serializa).
   */
  integrate(agentId, { message = 'Integrar cambios del agente' } = {}) {
    return this._serialize(async () => {
      await this._ensureReady();
      const branch = this.branchName(agentId);
      const ahead = await this._run(['rev-list', '--count', `${this.mainBranch}..${branch}`], {
        cwd: this.workspaceDir,
      });
      if ((Number(ahead.stdout.trim()) || 0) === 0) {
        return { merged: false, files: [] };
      }

      const currentBranch = await this._run(['symbolic-ref', '--quiet', '--short', 'HEAD'], {
        cwd: this.workspaceDir,
        allowFail: true,
      });
      if (!currentBranch.ok || currentBranch.stdout.trim() !== this.mainBranch) {
        throw new WorktreeError(
          `El proyecto principal ya no está en la rama «${this.mainBranch}». Vuelve a esa rama para poder juntar los cambios.`,
          'MAIN_BRANCH_CHANGED',
        );
      }

      const dirty = await this._run(['status', '--porcelain'], { cwd: this.workspaceDir });
      if (dirty.stdout.trim()) {
        throw new WorktreeError(
          'El proyecto principal tiene cambios sin guardar. Haz commit o guárdalos antes de que la oficina junte cambios.',
          'MAIN_DIRTY',
        );
      }

      const merge = await this._run(
        [...COMMIT_IDENTITY, 'merge', '--no-ff', '--no-edit', '-m', message, branch],
        { cwd: this.workspaceDir, allowFail: true },
      );
      if (!merge.ok) {
        const conflictFiles = await this._run(['diff', '--name-only', '--diff-filter=U'], {
          cwd: this.workspaceDir,
          allowFail: true,
        });
        const hasConflict = Boolean(conflictFiles.stdout.trim()) || /CONFLICT|Automatic merge failed/i.test(merge.stderr + merge.stdout);
        // Limpiamos cualquier estado de merge a medias antes de avisar.
        await this._run(['merge', '--abort'], { cwd: this.workspaceDir, allowFail: true });
        if (hasConflict) {
          const backup = await this._backupIfAhead(agentId, { quiet: true });
          const saved = backup ? ` Quedaron guardados en la rama «${backup}».` : '';
          throw new WorktreeError(
            `No se pudieron juntar los cambios de ${agentId} sin conflictos.${saved} Revísalos y vuelve a intentarlo.`,
            'MERGE_CONFLICT',
          );
        }
        const detail = cleanErrorMessage(merge.stderr || merge.stdout, 'error desconocido de git.');
        throw new WorktreeError(`No se pudieron juntar los cambios de ${agentId}: ${detail}`, 'MERGE_FAILED');
      }

      const filesOut = await this._run(['diff', '--name-only', 'HEAD^1', 'HEAD'], {
        cwd: this.workspaceDir,
        allowFail: true,
      });
      const files = filesOut.ok
        ? filesOut.stdout
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : [];
      return { merged: true, files };
    });
  }
}
