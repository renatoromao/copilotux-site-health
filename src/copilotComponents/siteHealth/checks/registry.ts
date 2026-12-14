import type { CheckId } from '../models/types';
import { externalSharingCheck } from './externalSharing';
import { inactivityCheck } from './inactivity';
import { largeFilesCheck } from './largeFiles';
import { ownershipCheck } from './ownership';
import { sensitivityLabelCheck } from './sensitivityLabel';
import { staleContentCheck } from './staleContent';
import { storageCheck } from './storage';
import type { ICheck } from './types';

/** All checks by id. Add a module here to add a check. */
export const CHECKS: Record<CheckId, ICheck> = {
  ownership: ownershipCheck,
  externalSharing: externalSharingCheck,
  sensitivityLabel: sensitivityLabelCheck,
  inactivity: inactivityCheck,
  storage: storageCheck,
  staleContent: staleContentCheck,
  largeFiles: largeFilesCheck
};
