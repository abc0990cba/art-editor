import { type ReactNode } from 'react'

import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip } from '../../shared/ui/index.tsx'
import { Button } from '../../shared/ui/shadcn/button.tsx'
import { Dialog, DialogContent, DialogTitle } from '../../shared/ui/shadcn/dialog.tsx'
import { Tooltip } from '../../shared/ui/tooltip.component.tsx'
import { useStore } from '../../state/editor.store.ts'
import { LatticeSetupFields } from './lattice-setup-fields.component.tsx'
import { ModularSetupFields } from './modular-setup-fields.component.tsx'
import { useProjectDialogForm } from './use-project-dialog-form.hook.ts'

/** Labeled field row: caption above the control; captions grow with the mobile type scale. */
function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={className ?? 'block'}>
      <span className="text-muted mb-1 block text-xs max-lg:text-sm">{label}</span>
      {children}
    </label>
  )
}

/**
 * Project creation/editing dialog (Photoshop/Photopea-style) on the shadcn dialog: creation (from
 * the home screen) names the project and picks a canvas size before the canvas exists; the same
 * dialog opens from the top bar's gear to rename or resize the open project — `scope="name"` (the
 * vector workspace) shows the name field only.
 */
export function ProjectDialog({
  mode,
  onClose,
  scope = 'full',
  onCreated,
}: {
  mode: 'create' | 'edit'
  onClose: () => void
  /** 'name' = rename-only (vector projects have no canvas size/grid) */
  scope?: 'full' | 'name'
  /** Create mode: called after the document is applied, with the dialog kept open for the caller */
  onCreated?: () => void
}) {
  const { t } = useI18n()
  const doc = useStore((s) => s.doc)
  const projectName = useStore((s) => s.projectName)
  const form = useProjectDialogForm({ mode, scope, onClose, onCreated, doc, projectName })
  const fieldClass =
    'w-full rounded-md border border-line bg-chip px-2 py-1.5 text-xs text-body outline-none focus:border-accent-line max-lg:min-h-11 max-lg:px-3 max-lg:text-base'

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="gap-3 p-4 max-lg:gap-4 lg:max-w-md lg:rounded-xl"
      >
        <div className="flex items-center justify-between">
          <DialogTitle className="text-body text-sm font-semibold tracking-wide">
            {mode === 'create' ? t('project.new') : t('project.settings')}
          </DialogTitle>
          <Tooltip label={t('dialog.close')}>
            <button
              type="button"
              onClick={onClose}
              className="text-muted hover:bg-chip-active hover:text-body rounded-md px-2 py-1 text-xs transition max-lg:h-11 max-lg:w-11 max-lg:text-base"
            >
              ✕
            </button>
          </Tooltip>
        </div>

        <Field label={t('project.name')}>
          <input
            type="text"
            value={form.name}
            placeholder={t('project.untitled')}
            onChange={(e) => form.setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') form.apply()
            }}
            className={fieldClass}
          />
        </Field>

        {scope !== 'name' && (
          <>
            <div className="flex flex-wrap gap-1">
              {(['lattice', 'modular', 'arrangement'] as const).map((k) => (
                <Chip key={k} active={form.kind === k} onClick={() => form.setKind(k)}>
                  {t(`project.canvasKind.${k}`)}
                </Chip>
              ))}
            </div>
            {form.kind === 'lattice' ? (
              <LatticeSetupFields
                cols={form.cols}
                rows={form.rows}
                gridType={form.gridType}
                even={form.even}
                rotation={form.rotation}
                onCols={form.setCols}
                onRows={form.setRows}
                onGridType={form.setGridTypeLocal}
                onEven={form.setEven}
                onRotation={form.setRotation}
              />
            ) : form.kind === 'modular' ? (
              <ModularSetupFields
                slotCols={form.slotCols}
                slotRows={form.slotRows}
                wide={form.wide}
                gutter={form.gutter}
                syncAxes={form.syncAxes}
                cornerRadius={form.cornerRadius}
                inset={form.inset}
                onSlotCols={form.setSlotCols}
                onSlotRows={form.setSlotRows}
                onWide={form.setWide}
                onGutter={form.setGutter}
                onSyncAxes={form.setSyncAxes}
                onCornerRadius={form.setCornerRadius}
                onInset={form.setInset}
              />
            ) : (
              <p className="text-muted text-xs leading-snug">{t('arrangement.createHint')}</p>
            )}
          </>
        )}

        <div className="flex items-center justify-end gap-2 pt-1 max-lg:mt-auto max-lg:gap-3 max-lg:pt-3 max-lg:pb-1">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="text-body border-line bg-chip hover:border-chip-line hover:bg-chip dark:border-line dark:bg-chip dark:text-body dark:hover:bg-chip h-auto px-3 py-1.5 text-xs font-normal max-lg:min-h-11 max-lg:flex-1"
          >
            {t('projects.cancel')}
          </Button>
          <Button
            type="button"
            onClick={form.apply}
            className="h-auto px-3 py-1.5 text-xs max-lg:min-h-11 max-lg:flex-1"
          >
            {mode === 'create' ? t('project.create') : t('project.apply')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
