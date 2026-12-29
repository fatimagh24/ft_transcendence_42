package com.halaqa.halaqabackend.user.repository;

import com.halaqa.halaqabackend.user.entity.UserSetting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserSettingRepository extends JpaRepository<UserSetting, String> {
}
