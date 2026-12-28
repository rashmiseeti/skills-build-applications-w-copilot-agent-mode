import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Invalid activity input'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes < 1
  ) {
    throw Object.assign(new Error('Valid userId, teamId, type, and minutes are required'), { status: 400 });
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw Object.assign(new Error('Invalid user or team ID'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);

  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }

  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Team input is required'), { status: 400 });
  }

  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('Team mascot is required'), { status: 400 });
  }

  let memberIds: mongoose.Types.ObjectId[] = [];
  if (members !== undefined) {
    if (!Array.isArray(members) || members.some((member) => typeof member !== 'string' || !mongoose.isValidObjectId(member))) {
      throw Object.assign(new Error('Valid member IDs are required'), { status: 400 });
    }

    memberIds = members as mongoose.Types.ObjectId[];
    const existingUsers = await User.find({
      _id: { $in: memberIds },
    }).select('_id').lean();
    if (existingUsers.length !== memberIds.length) {
      throw Object.assign(new Error('One or more team members were not found'), { status: 404 });
    }
  }

  return Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    { $sort: { totalPoints: -1 } },
  ]);

  const teamIds = totals.map((entry: { _id: mongoose.Types.ObjectId }) => entry._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map(
    teams.map((team) => [team._id.toString(), team.name]),
  );

  return totals
    .map((entry: { _id: mongoose.Types.ObjectId; totalPoints: number }) => ({
      teamName: teamNames.get(entry._id.toString()) ?? '',
      totalPoints: entry.totalPoints,
    }))
    .filter((entry: { teamName: string }) => entry.teamName.length > 0)
    .map((entry: { teamName: string; totalPoints: number }, index: number) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const [recentActivity, workouts] = await Promise.all([
    Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean(),
    Workout.find().lean(),
  ]);
  const activityFocus: Record<string, string> = {
    run: 'endurance',
    cycle: 'endurance',
    walk: 'endurance',
    strength: 'strength',
  };
  const goalFocus = user.fitnessGoal?.trim().toLowerCase();
  const recentFocus = recentActivity
    ? activityFocus[recentActivity.type.trim().toLowerCase()] ?? recentActivity.type.trim().toLowerCase()
    : undefined;
  const hasGoalMatch = goalFocus
    ? workouts.some((workout) => workout.focus.trim().toLowerCase() === goalFocus)
    : false;
  const focus = hasGoalMatch ? goalFocus : recentFocus ?? goalFocus;

  return workouts
    .map((workout) => {
      const matchesGoal = Boolean(goalFocus && workout.focus.trim().toLowerCase() === goalFocus);
      const matchesActivity = Boolean(recentFocus && workout.focus.trim().toLowerCase() === recentFocus);
      const reason = matchesGoal
        ? `Recommended to support your ${user.fitnessGoal} fitness goal.`
        : matchesActivity && recentActivity
          ? `Recommended based on your recent ${recentActivity.type} activity.`
          : `A workout option for your ${user.fitnessGoal} fitness goal.`;
      return { ...workout, reason, matchesFocus: workout.focus.trim().toLowerCase() === focus };
    })
    .sort((left, right) => Number(right.matchesFocus) - Number(left.matchesFocus))
    .map(({ matchesFocus: _matchesFocus, ...workout }) => workout);
}

export { User };
