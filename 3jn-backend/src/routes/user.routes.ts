
import { Router } from 'express';
import { getMyCampaigns, getMyInvestments, updateUserProfile, getMyProfile } from '@/controllers/user.controller';
import { requireRole } from '@/middleware/rbac.middleware';

const router = Router();

router.get('/profile', getMyProfile);
router.get('/campaigns', requireRole('ProjectOwner'), getMyCampaigns);
router.get('/investments', requireRole('Investor'), getMyInvestments);
router.patch('/profile', updateUserProfile);


export default router;
