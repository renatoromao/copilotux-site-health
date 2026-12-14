import * as React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  Spinner,
  Text,
  makeStyles,
  tokens
} from '@fluentui/react-components';
import { Search16Regular } from '@fluentui/react-icons';

import type { IEvidenceItem, ISiteReport } from '../models/types';
import type { IExternalPermission, IMember } from '../services/ActionService';
import { toGraphError } from '../services/GraphService';
import { format } from '../services/format';
import type { IStrings } from './ISiteHealthProps';
import { useSiteHealth } from './SiteHealthContext';

const useStyles = makeStyles({
  content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  options: { maxHeight: '240px', overflowY: 'auto' },
  change: {
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS
  },
  muted: { color: tokens.colorNeutralForeground3 }
});

export function actionErrorText(error: unknown, s: IStrings): string {
  const e = toGraphError(error);
  return e.kind === 'forbidden' ? s.ActionForbidden : e.kind === 'throttled' ? s.ErrorThrottled : e.kind === 'notFound' ? s.ActionNotFound : format(s.ActionFailed, e.message);
}

type Step = 'loading' | 'pick' | 'confirm' | 'saving';

/** Guarded "add owner": pick a member, see exactly what changes, confirm. */
export function AddOwnerDialog(p: { report: ISiteReport | undefined; onClose: () => void; onDone: (siteId: string, message: string) => void }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const [step, setStep] = React.useState<Step>('loading');
  const [members, setMembers] = React.useState<IMember[]>([]);
  const [filter, setFilter] = React.useState<string>('');
  const [selected, setSelected] = React.useState<string>('');
  const [error, setError] = React.useState<string>('');
  const site = p.report?.site;

  React.useEffect(() => {
    if (!site?.groupId) {
      return undefined;
    }
    let live = true;
    setStep('loading');
    setError('');
    setSelected('');
    setFilter('');
    ctx.services.actions
      .listPromotableMembers(site.groupId)
      .then((list) => live && (setMembers(list), setStep('pick')))
      .catch((e) => live && (setError(actionErrorText(e, s)), setMembers([]), setStep('pick')));
    return () => {
      live = false;
    };
  }, [site?.id]);

  const member: IMember | undefined = members.find((m) => m.id === selected);
  const visible: IMember[] = members.filter((m) => `${m.displayName} ${m.mail ?? ''}`.toLowerCase().indexOf(filter.toLowerCase()) !== -1).slice(0, 50);

  const confirm = async (): Promise<void> => {
    if (!site?.groupId || !member) {
      return;
    }
    setStep('saving');
    setError('');
    try {
      await ctx.services.actions.addOwner(site.groupId, member.id);
      p.onDone(site.id, format(s.AddOwnerDone, member.displayName, site.title));
    } catch (e) {
      setError(actionErrorText(e, s));
      setStep('confirm');
    }
  };

  return (
    <Dialog open={!!p.report} onOpenChange={(_e, d) => !d.open && step !== 'saving' && p.onClose()} modalType="alert">
      <DialogSurface aria-describedby={undefined}>
        <DialogBody>
          <DialogTitle>{s.AddOwnerTitle}</DialogTitle>
          <DialogContent className={styles.content}>
            {error && (
              <MessageBar intent="error">
                <MessageBarBody>{error}</MessageBarBody>
              </MessageBar>
            )}
            {step === 'loading' && <Spinner size="small" label={s.LoadingMembers} />}
            {step === 'pick' && members.length === 0 && !error && <Text>{s.NoMembers}</Text>}
            {step === 'pick' && members.length > 0 && (
              <>
                <Text>{format(s.AddOwnerPick, site?.title ?? '')}</Text>
                <Field label={s.FilterMembers}>
                  <Input contentBefore={<Search16Regular />} value={filter} onChange={(_e, d) => setFilter(d.value)} />
                </Field>
                <RadioGroup className={styles.options} value={selected} onChange={(_e, d) => setSelected(d.value)} aria-label={s.MembersLabel}>
                  {visible.map((m) => (
                    <Radio key={m.id} value={m.id} label={m.mail ? `${m.displayName} (${m.mail})` : m.displayName} />
                  ))}
                </RadioGroup>
              </>
            )}
            {(step === 'confirm' || step === 'saving') && member && (
              <div className={styles.change} role="group" aria-label={s.WhatWillChange}>
                <Text weight="semibold">{s.WhatWillChange}</Text>
                <Text>{format(s.AddOwnerChange, member.displayName, site?.title ?? '')}</Text>
                <Text size={200}>{s.AddOwnerEffect}</Text>
                <Text size={200} className={styles.muted}>{s.AddOwnerUndo}</Text>
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={step === 'saving'} onClick={step === 'confirm' ? () => setStep('pick') : p.onClose}>
              {step === 'confirm' ? s.Back : s.Cancel}
            </Button>
            {step === 'pick' && (
              <Button appearance="primary" disabled={!member} onClick={() => setStep('confirm')}>
                {s.Next}
              </Button>
            )}
            {(step === 'confirm' || step === 'saving') && (
              <Button appearance="primary" disabled={step === 'saving'} icon={step === 'saving' ? <Spinner size="tiny" /> : undefined} onClick={confirm}>
                {s.ConfirmAddOwner}
              </Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

export function roleLabel(roles: string[], s: IStrings): string {
  return roles.indexOf('write') !== -1 || roles.indexOf('owner') !== -1 ? s.RoleEdit : s.RoleView;
}

export function permissionLabel(perm: IExternalPermission, s: IStrings): string {
  const who: string = perm.grantees.join(', ');
  switch (perm.kind) {
    case 'anonymousLink':
      return s.PermAnonymousLink;
    case 'guestLink':
      return format(s.PermGuestLink, who);
    default:
      return format(s.PermGuest, who);
  }
}

/** Guarded "stop sharing": pick one external permission on the file, see what changes, confirm. */
export function StopSharingDialog(p: {
  target: { report: ISiteReport; item: IEvidenceItem } | undefined;
  onClose: () => void;
  onDone: (siteId: string, message: string) => void;
}): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const [step, setStep] = React.useState<Step>('loading');
  const [perms, setPerms] = React.useState<IExternalPermission[]>([]);
  const [selected, setSelected] = React.useState<string>('');
  const [error, setError] = React.useState<string>('');
  const item = p.target?.item;

  React.useEffect(() => {
    if (!item?.driveId || !item.itemId) {
      return undefined;
    }
    let live = true;
    setStep('loading');
    setError('');
    setSelected('');
    ctx.services.actions
      .listExternalPermissions(item.driveId, item.itemId)
      .then((list) => {
        if (live) {
          setPerms(list);
          setSelected(list.length === 1 ? list[0].id : '');
          setStep('pick');
        }
      })
      .catch((e) => live && (setError(actionErrorText(e, s)), setPerms([]), setStep('pick')));
    return () => {
      live = false;
    };
  }, [item?.id]);

  const perm: IExternalPermission | undefined = perms.find((x) => x.id === selected);

  const confirm = async (): Promise<void> => {
    if (!p.target || !item?.driveId || !item.itemId || !perm) {
      return;
    }
    setStep('saving');
    setError('');
    try {
      await ctx.services.actions.stopSharing(item.driveId, item.itemId, perm.id);
      p.onDone(p.target.report.site.id, format(s.StopSharingDone, item.name));
    } catch (e) {
      setError(actionErrorText(e, s));
      setStep('confirm');
    }
  };

  return (
    <Dialog open={!!p.target} onOpenChange={(_e, d) => !d.open && step !== 'saving' && p.onClose()} modalType="alert">
      <DialogSurface aria-describedby={undefined}>
        <DialogBody>
          <DialogTitle>{s.StopSharingTitle}</DialogTitle>
          <DialogContent className={styles.content}>
            {error && (
              <MessageBar intent="error">
                <MessageBarBody>{error}</MessageBarBody>
              </MessageBar>
            )}
            {step === 'loading' && <Spinner size="small" label={s.LoadingSharing} />}
            {step === 'pick' && perms.length === 0 && !error && <Text>{s.NoExternalSharing}</Text>}
            {step === 'pick' && perms.length > 0 && (
              <>
                <Text>{format(s.StopSharingPick, item?.name ?? '')}</Text>
                <RadioGroup className={styles.options} value={selected} onChange={(_e, d) => setSelected(d.value)} aria-label={s.SharingLabel}>
                  {perms.map((x) => (
                    <Radio key={x.id} value={x.id} label={`${permissionLabel(x, s)} · ${roleLabel(x.roles, s)}`} />
                  ))}
                </RadioGroup>
              </>
            )}
            {(step === 'confirm' || step === 'saving') && perm && (
              <div className={styles.change} role="group" aria-label={s.WhatWillChange}>
                <Text weight="semibold">{s.WhatWillChange}</Text>
                <Text>{format(s.StopSharingChange, permissionLabel(perm, s), item?.name ?? '', p.target?.report.site.title ?? '')}</Text>
                <Text size={200}>{s.StopSharingEffect}</Text>
                <Text size={200} className={styles.muted}>{s.StopSharingUndo}</Text>
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={step === 'saving'} onClick={step === 'confirm' ? () => setStep('pick') : p.onClose}>
              {step === 'confirm' ? s.Back : s.Cancel}
            </Button>
            {step === 'pick' && perms.length > 0 && (
              <Button appearance="primary" disabled={!perm} onClick={() => setStep('confirm')}>
                {s.Next}
              </Button>
            )}
            {(step === 'confirm' || step === 'saving') && (
              <Button appearance="primary" disabled={step === 'saving'} icon={step === 'saving' ? <Spinner size="tiny" /> : undefined} onClick={confirm}>
                {s.ConfirmStopSharing}
              </Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
