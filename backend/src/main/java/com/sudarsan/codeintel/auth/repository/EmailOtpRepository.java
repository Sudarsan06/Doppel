
package com.sudarsan.codeintel.auth.repository;

import com.sudarsan.codeintel.auth.entity.EmailOtp;
import com.sudarsan.codeintel.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface EmailOtpRepository extends JpaRepository<EmailOtp, UUID> {

    Optional<EmailOtp> findByUserAndVerifiedFalse(User user);

    void deleteByUser(User user);
}
