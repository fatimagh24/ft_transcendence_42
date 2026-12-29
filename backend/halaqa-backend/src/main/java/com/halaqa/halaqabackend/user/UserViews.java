package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserPinRepository;
import org.springframework.stereotype.Component;

@Component
public class UserViews {

    private final TwoFactorRepository twoFactor;
    private final UserPinRepository pins;

    public UserViews(TwoFactorRepository twoFactor, UserPinRepository pins) {
        this.twoFactor = twoFactor;
        this.pins = pins;
    }

    public MeResponse me(User user) {
        Person person = PersonFactory.from(user);
        return new MeResponse(
                person.id(), person.name(), person.initials(), person.avatarUrl(), person.deleted(),
                user.getEmail(),
                text(user.getTagline()), text(user.getBio()), text(user.getUniversity()),
                text(user.getMajor()), text(user.getYear()),
                user.getSkills(), user.getInterests(), user.getGoals(), user.getLinks(),
                user.getPasswordHash() != null,
                twoFactor.isEnabled(user.getId()),
                user.getPresence(),
                pins.findGroupIds(user.getId()),
                user.getPendingEmail(),
                user.getCreatedAt());
    }

    // Profile text is "" when blank, like group.course (§5.1): the client never sees null there.
    public static String text(String value) {
        return value == null ? "" : value;
    }
}
