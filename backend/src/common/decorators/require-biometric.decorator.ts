// backend/src/common/decorators/require-biometric.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const BIOMETRIC_KEY = 'requireBiometric';
export const RequireBiometric = () => SetMetadata(BIOMETRIC_KEY, true);