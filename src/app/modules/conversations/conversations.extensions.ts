import { computed, inject } from '@angular/core';
import { SpecialEducationScopeService, StudentLink, supervisesBranch } from '@core';

/** A Supervisor writes to the guardians from the student file. Administrators hold every permission, so who they supervise decides. */
export const CONVERSATIONS_STUDENT_LINKS: StudentLink[] = [
  {
    key: 'new-conversation',
    labelKey: 'studentLinks.newConversation',
    icon: 'forum',
    route: () => '/conversations/new',
    queryParams: (studentId) => ({ studentId }),
    visible: (student) => {
      const { scope } = inject(SpecialEducationScopeService);
      return computed(() => {
        const s = student();
        return !!s && supervisesBranch(scope(), s.branchId);
      });
    },
  },
];
