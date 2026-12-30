import { Signal, computed, inject } from '@angular/core';
import { NotificationService } from '@core';
import { Loaded } from '@shared';
import { map } from 'rxjs';
import { ErasureApi } from '../data-access/erasure.api';
import { HoldReason } from '../data-access/erasure.models';
import { StudentDetails, StudentInBranch } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { ErasureDialogs } from './erasure-dialogs';
import { FileAction } from './file-action';
import { HoldDialog, HoldDialogData } from './hold-dialog';
import { holdLifter } from './lift-hold';
import { RecordRequestDialog } from './record-request-dialog';
import { StudentPermissions } from './student-permissions';

/**
 * On the student file: records a request for erasure, or leads to the one that is open, and for who decides the hold with its reason.
 * When the state could not be read, nothing is offered that depends on it. Call it in an injection context of a page that provides
 * `ErasureDialogs` and `StudentPermissions`.
 */
export function erasureOnFile(student: Signal<StudentDetails | null>): {
  actions: Signal<FileAction[]>;
  /** Why the student is on hold; null when they are not, or for who may not know it. */
  onHold: Signal<HoldReason | null>;
} {
  const api = inject(ErasureApi);
  const permissions = inject(StudentPermissions);
  const dialogs = inject(ErasureDialogs);
  const notifications = inject(NotificationService);
  const liftHold = holdLifter();

  /** The file is read again after each change of it, which says nothing new here. */
  const asked = computed<StudentInBranch | null>(
    () => {
      const s = student();
      return s && { id: s.id, branchId: s.branchId };
    },
    { equal: (a, b) => a?.id === b?.id && a?.branchId === b?.branchId },
  );
  const canRequest = computed(() => permissions.has(SP.erasureRequest));
  const canDecide = computed(() => permissions.has(SP.erasureDecide));

  const openRequest = Loaded.following(() => {
    const s = asked();
    return s && (canRequest() || canDecide())
      ? api
          .requests({ open: true, page: 1, pageSize: 1 }, s)
          .pipe(map((p) => ({ exists: p.totalCount > 0 })))
      : null;
  });
  const hold = Loaded.following(() => {
    const s = asked();
    return s && canDecide()
      ? api.holds(s).pipe(map(([stands]) => ({ stands: stands ?? null })))
      : null;
  });

  const record = (s: StudentDetails): void => {
    dialogs.open<boolean, StudentDetails>(RecordRequestDialog, s).subscribe((recorded) => {
      if (recorded) notifications.success('students.erasure.request.recorded');
      openRequest.reload();
    });
  };
  const place = ({ id, branchId, fullNameAr, fullNameEn, studentNumber }: StudentDetails): void => {
    dialogs
      .open<boolean, HoldDialogData>(HoldDialog, {
        id,
        branchId,
        fullNameAr,
        fullNameEn,
        studentNumber,
      })
      .subscribe((placed) => {
        if (placed) notifications.success('students.erasure.hold.placed');
        hold.reload();
      });
  };
  const lift = async (s: StudentDetails): Promise<void> => {
    if (await liftHold(s, s.fullNameAr, s.fullNameEn)) hold.reload();
  };

  const T = 'students.erasure';
  const requestActions = (s: StudentDetails): FileAction[] => {
    const open = openRequest.value();
    if (open?.exists) {
      const link = '/students/erasure';
      return [{ key: 'request', labelKey: `${T}.request.isOpen`, icon: 'person_remove', link }];
    }
    if (!open || !canRequest()) return [];
    const run = () => record(s);
    return [{ key: 'record', labelKey: `${T}.request.record`, icon: 'person_remove', run }];
  };
  const holdActions = (s: StudentDetails): FileAction[] => {
    const known = hold.value();
    if (!known) return [];
    return known.stands
      ? [
          {
            key: 'lift-hold',
            labelKey: `${T}.hold.lift`,
            icon: 'front_hand',
            run: () => void lift(s),
          },
        ]
      : [{ key: 'hold', labelKey: `${T}.hold.action`, icon: 'front_hand', run: () => place(s) }];
  };
  return {
    actions: computed(() => {
      const s = student();
      return s ? [...requestActions(s), ...holdActions(s)] : [];
    }),
    onHold: computed(() => hold.value()?.stands?.reason ?? null),
  };
}
